"""Regression tests for validation, determinism, leakage and tamper cases."""
import json
import os
import subprocess
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.click_source import ClickSourceError, click_module_metrics
from app.evaluation import EvaluationError, _prompt, create_run, list_models, list_runs
from app.factory import export_harbor_task, generate_task, get_task, list_tasks, public_task, score_answer
from app.main import app
from app.schemas import GenerateRequest


class HardeningTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        root = Path(self.temp.name)
        self.root = root
        self.patches = [
            patch("app.factory.TASKS_DIR", root / "tasks"),
            patch("app.factory.HARBOR_DIR", root / "harbor"),
            patch("app.main.HARBOR_DIR", root / "harbor"),
            patch("app.evaluation.RUNS_DIR", root / "runs"),
            patch.dict(os.environ, {"VISTALAB_MODELS_JSON": "[]", "VISTALAB_ALLOW_PERSONAL_SPEND": "false"}),
        ]
        for item in self.patches:
            item.start()
        os.environ.pop("VISTALAB_ALLOW_REFERENCE_ACCESS", None)
        self.client = TestClient(app)

    def tearDown(self):
        for item in reversed(self.patches):
            item.stop()
        self.temp.cleanup()

    def generate(self, **overrides):
        payload = {"chart_type": "bar", "domain": "demand", "question_type": "highest",
                   "difficulty": "easy", "item_count": 5, "seed": 418}
        payload.update(overrides)
        response = self.client.post("/api/tasks/generate", json=payload)
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    # -- determinism -----------------------------------------------------
    def test_same_seed_rerun_identical_and_different_seed_differs(self):
        first = generate_task(GenerateRequest(seed=418, domain="demand", question_type="highest"))
        second = generate_task(GenerateRequest(seed=418, domain="demand", question_type="highest"))
        self.assertEqual(first["id"], second["id"])
        self.assertEqual(first["image_sha256"], second["image_sha256"])
        self.assertEqual(first["target"], second["target"])
        self.assertEqual(first["created_at"], second["created_at"])
        other = generate_task(GenerateRequest(seed=419, domain="demand", question_type="highest"))
        self.assertNotEqual(first["id"], other["id"])
        self.assertNotEqual(first["image_sha256"], other["image_sha256"])
        self.assertNotEqual(first["source_data"], other["source_data"])

    def test_concurrent_generation_does_not_mix_charts(self):
        results, errors = {}, []
        def work(seed):
            try:
                results[seed] = generate_task(GenerateRequest(seed=seed, domain="inventory", question_type="difference"))
            except Exception as error:  # noqa: BLE001 - collected and asserted below
                errors.append(error)
        threads = [threading.Thread(target=work, args=(seed,)) for seed in (11, 22, 33, 44)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
        self.assertEqual(errors, [])
        self.assertEqual(len({r["image_sha256"] for r in results.values()}), 4)
        for record in results.values():
            self.assertTrue(score_answer(record, json.dumps(record["target"]))["correct"])

    # -- leakage ---------------------------------------------------------
    def test_public_task_and_export_do_not_leak_answer_or_seed(self):
        task = self.generate()
        for private in ("reference_answer", "target", "source_data", "evidence", "metric"):
            self.assertNotIn(private, task)
        record = get_task(task["id"])
        self.assertNotIn("reference_answer", public_task(record))
        scored = self.client.post(f"/api/tasks/{task['id']}/evaluate",
                                  json={"answer": json.dumps(record["target"])}).json()
        self.assertTrue(scored["correct"])
        self.assertNotIn("reference_answer", scored)
        package = export_harbor_task(record)
        workspace_files = {p.relative_to(package / "environment" / "workspace").as_posix()
                           for p in (package / "environment" / "workspace").rglob("*") if p.is_file()}
        self.assertEqual(workspace_files, {"chart.png"})
        instruction = (package / "instruction.md").read_text(encoding="utf-8")
        self.assertNotIn(record["reference_answer"], instruction)
        self.assertNotIn("reference.json", instruction)
        generation = json.loads((package / "generation.json").read_text(encoding="utf-8"))
        self.assertNotIn("seed", generation)
        self.assertNotIn("generation_settings", generation)
        readme = (package / "README.md").read_text(encoding="utf-8")
        self.assertNotIn(str(package), readme)
        self.assertIn("harbor run -p . -a oracle", readme)
        self.assertIn("python:3.11.13-slim-bookworm", (package / "environment" / "Dockerfile").read_text(encoding="utf-8"))

    def test_reexport_removes_stale_workspace_files(self):
        record = generate_task(GenerateRequest(seed=418, domain="demand", question_type="highest"))
        package = export_harbor_task(record)
        leaked = package / "environment" / "workspace" / "nested" / "answer.json"
        leaked.parent.mkdir(parents=True)
        leaked.write_text(json.dumps(record["target"]), encoding="utf-8")
        package = export_harbor_task(record)
        remaining = {p.relative_to(package / "environment" / "workspace").as_posix()
                     for p in (package / "environment" / "workspace").rglob("*") if p.is_file()}
        self.assertEqual(remaining, {"chart.png"})

    def test_reference_endpoint_gated_and_health_reflects_models(self):
        task = self.generate()
        self.assertEqual(self.client.get(f"/api/tasks/{task['id']}/reference").status_code, 403)
        with patch.dict(os.environ, {"VISTALAB_ALLOW_REFERENCE_ACCESS": "true"}):
            self.assertEqual(self.client.get(f"/api/tasks/{task['id']}/reference").status_code, 200)
        health = self.client.get("/api/health").json()
        self.assertEqual(health["model_calls"], "disabled_until_approved")

    # -- tamper / corrupt storage ---------------------------------------
    def test_tampered_task_record_is_rejected(self):
        task = self.generate()
        task_dir = self.root / "tasks" / task["id"]
        public = json.loads((task_dir / "task.json").read_text(encoding="utf-8"))
        public["image_file"] = "../../../etc/passwd"
        (task_dir / "task.json").write_text(json.dumps(public), encoding="utf-8")
        self.assertIsNone(get_task(task["id"]))
        self.assertEqual(self.client.get(f"/api/tasks/{task['id']}/image").status_code, 404)
        self.assertEqual(list_tasks(), [])

    def test_corrupt_task_and_run_files_do_not_crash_listings(self):
        bad_task = self.root / "tasks" / ("b" * 24)
        bad_task.mkdir(parents=True)
        (bad_task / "task.json").write_text("[]", encoding="utf-8")
        (bad_task / "reference.json").write_text("{}", encoding="utf-8")
        runs = self.root / "runs"
        runs.mkdir(parents=True, exist_ok=True)
        (runs / "bad.json").write_text("[]", encoding="utf-8")
        self.assertEqual(list_tasks(), [])
        self.assertEqual(list_runs(), [])
        self.assertEqual(self.client.get("/api/tasks").status_code, 200)
        self.assertEqual(self.client.get("/api/runs").status_code, 200)

    def test_harbor_verifier_tampered_answer_fails_and_clears_stale_reward(self):
        record = generate_task(GenerateRequest(chart_type="line", domain="service", question_type="trend", seed=33))
        package = export_harbor_task(record)
        workspace = self.root / "ws"
        workspace.mkdir()
        reward = self.root / "reward.txt"
        reward.write_text("1.0\n", encoding="utf-8")  # stale pass from a prior run
        env = {**os.environ, "VISTALAB_WORKSPACE_DIR": str(workspace),
               "VISTALAB_TESTS_DIR": str(package / "tests"), "VISTALAB_REWARD_PATH": str(reward)}
        tampered = dict(record["target"], amount=record["target"]["amount"] + 1)
        (workspace / "answer.json").write_text(json.dumps(tampered), encoding="utf-8")
        subprocess.run([sys.executable, str(package / "tests" / "verify.py")],
                       check=True, capture_output=True, text=True, env=env)
        self.assertEqual(reward.read_text(encoding="utf-8").strip(), "0.0")
        # Even a crashing verifier input (answer.json is a directory) fails closed.
        (workspace / "answer.json").unlink()
        (workspace / "answer.json").mkdir()
        reward.write_text("1.0\n", encoding="utf-8")
        subprocess.run([sys.executable, str(package / "tests" / "verify.py")],
                       check=True, capture_output=True, text=True, env=env)
        self.assertEqual(reward.read_text(encoding="utf-8").strip(), "0.0")

    # -- invalid inputs --------------------------------------------------
    def test_invalid_generate_and_run_inputs_rejected(self):
        for payload in ({"seed": True}, {"seed": 1.0}, {"seed": -1}, {"item_count": "5"},
                        {"item_count": 2}, {"item_count": 9}, {"chart_type": "pie"},
                        {"domain": "click", "chart_type": "line"}, {"unknown": 1}):
            response = self.client.post("/api/tasks/generate", json=payload)
            self.assertEqual(response.status_code, 422, payload)
        task = self.generate()
        for payload in ({"task_ids": []}, {"task_ids": [""]}, {"task_ids": ["x" * 500]},
                        {"task_ids": [task["id"]], "max_calls": True},
                        {"task_ids": [task["id"]], "max_cost_usd": "inf"}):
            response = self.client.post("/api/runs", json=payload)
            self.assertEqual(response.status_code, 422, payload)
        self.assertEqual(self.client.post(f"/api/tasks/{task['id']}/evaluate",
                                          json={"answer": "   "}).status_code, 422)
        oversized = self.client.post("/api/tasks/generate",
                                     content=b'{"seed": 1, "pad": "' + b"x" * 70000 + b'"}',
                                     headers={"Content-Type": "application/json"})
        self.assertEqual(oversized.status_code, 413)

    def test_score_answer_tampering_and_malformed_variants(self):
        record = generate_task(GenerateRequest(chart_type="line", domain="service", question_type="trend", seed=33))
        self.assertEqual(score_answer(record, '{"direction":"sideways","amount":1}')["response_status"], "malformed")
        self.assertEqual(score_answer(record, '{"direction":"increased","amount":true}')["response_status"], "malformed")
        extra = dict(record["target"], extra=1)
        self.assertEqual(score_answer(record, json.dumps(extra))["response_status"], "malformed")
        self.assertNotIn("reference_answer", score_answer(record, json.dumps(record["target"])))

    # -- click source ----------------------------------------------------
    def test_dirty_click_tree_rejected(self):
        def fake_git(args, **kwargs):
            stdout = "cf19179e8e2fd54c601378cec9e0d21bb12b6fb1\n" if "rev-parse" in args else " M src/click/core.py\n"
            return type("Completed", (), {"stdout": stdout})()
        with patch("app.click_source.subprocess.run", side_effect=fake_git):
            with self.assertRaisesRegex(ClickSourceError, "modified or untracked"):
                click_module_metrics()

    def test_click_prompt_wording(self):
        system, _ = _prompt({"category": "click", "question": "Q?", "answer_schema": {}})
        self.assertIn("pallets/click", system)
        self.assertNotIn("synthetic operations", system)
        system, _ = _prompt({"category": "demand", "question": "Q?", "answer_schema": {}})
        self.assertIn("synthetic operations", system)

    # -- evaluation config ----------------------------------------------
    def test_model_registry_and_endpoint_hardening(self):
        base = {"id": "m", "provider": "openai_compatible", "model": "x", "approved": True,
                "endpoint_env": "EP", "api_key_env": "K", "max_cost_per_call_usd": 0.1}
        env = {"EP": "http://localhost.evil.example/v1", "K": "secret"}
        with patch.dict(os.environ, {**env, "VISTALAB_MODELS_JSON": json.dumps([base])}):
            model = list_models()["models"][0]
            self.assertFalse(model["ready"])
            self.assertEqual(model["disabled_reason"], "endpoint_must_use_https_or_loopback_http")
        nan_cost = {**base, "max_cost_per_call_usd": float("nan")}
        with patch.dict(os.environ, {"EP": "https://example.com/v1", "K": "secret",
                                     "VISTALAB_MODELS_JSON": json.dumps([nan_cost])}):
            model = list_models()["models"][0]
            self.assertFalse(model["ready"])
            self.assertEqual(model["disabled_reason"], "per_call_cost_ceiling_required")
        invalid = {**base, "provider": "unknown_provider"}
        with patch.dict(os.environ, {"VISTALAB_MODELS_JSON": json.dumps([invalid])}):
            with self.assertRaises(EvaluationError):
                list_models()
        with patch.dict(os.environ, {"VISTALAB_MAX_RUN_CALLS": "not-a-number"}):
            self.assertEqual(list_models()["max_run_calls"], 20)

    def test_create_run_rejects_non_list_ids_and_nan_cap(self):
        with self.assertRaises(EvaluationError):
            create_run({"mode": "mock", "task_ids": "abc"})
        task = self.generate()
        with self.assertRaises(EvaluationError):
            create_run({"mode": "live", "task_ids": [task["id"]], "model_ids": ["m"],
                        "confirm_usage": True, "max_cost_usd": float("nan")})


if __name__ == "__main__":
    unittest.main()
