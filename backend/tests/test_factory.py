import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import tomllib
from PIL import Image

from app.click_source import ClickSourceError, click_module_metrics
from app.factory import (
    TaskValidationError,
    _validate_generated_task,
    export_harbor_task,
    generate_task,
    score_answer,
)
from app.schemas import GenerateRequest


class FactoryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.tasks = self.root / "tasks"
        self.harbor = self.root / "harbor"
        self.task_dirs = patch("app.factory.TASKS_DIR", self.tasks)
        self.harbor_dirs = patch("app.factory.HARBOR_DIR", self.harbor)
        self.task_dirs.start()
        self.harbor_dirs.start()

    def tearDown(self):
        self.task_dirs.stop()
        self.harbor_dirs.stop()
        self.temp.cleanup()

    def test_seeded_generation_is_repeatable_and_private(self):
        request = GenerateRequest(chart_type="bar", domain="demand", question_type="highest", seed=418, difficulty="medium")
        first = generate_task(request)
        second = generate_task(request)
        self.assertEqual(first["id"], second["id"])
        self.assertEqual(first["image_sha256"], second["image_sha256"])
        task_dir = self.tasks / first["id"]
        public = json.loads((task_dir / "task.json").read_text(encoding="utf-8"))
        private = json.loads((task_dir / "reference.json").read_text(encoding="utf-8"))
        self.assertNotIn("reference_answer", public)
        self.assertNotIn("source_data", public)
        self.assertIn("reference_answer", private)
        self.assertTrue(public["validation"]["valid"])

    def test_click_baseline_drives_visual_chart_and_private_answer(self):
        request = GenerateRequest(chart_type="bar", domain="click", question_type="highest", difficulty="medium", item_count=8, seed=918)
        first = generate_task(request)
        second = generate_task(request)
        self.assertEqual(first["id"], second["id"])
        self.assertEqual(first["image_sha256"], second["image_sha256"])
        self.assertEqual(first["family"], "repository-derived-visual-chart")
        self.assertEqual(first["generation_settings"]["source_repository"], "pallets/click")
        self.assertEqual(first["generation_settings"]["source_commit"], "cf19179e8e2fd54c601378cec9e0d21bb12b6fb1")
        rows, commit = click_module_metrics()
        self.assertEqual(commit, first["generation_settings"]["source_commit"])
        self.assertTrue(set(row["label"] for row in first["source_data"]).issubset({row["label"] for row in rows}))
        self.assertTrue(all(row["source_path"].startswith("src/click/") for row in first["source_data"]))
        disk_record = json.loads((self.tasks / first["id"] / "task.json").read_text(encoding="utf-8"))
        self.assertNotIn("source_data", disk_record)
        self.assertNotIn("reference_answer", disk_record)
        self.assertTrue(score_answer(first, json.dumps(first["target"]))["correct"])

    def test_click_source_rejects_unavailable_baseline(self):
        request = GenerateRequest(chart_type="bar", domain="click", question_type="highest", seed=7)
        with patch("app.click_source.subprocess.run", return_value=type("Completed", (), {"stdout": "deadbeef\n"})()):
            with self.assertRaisesRegex(ClickSourceError, "requires pinned commit"):
                generate_task(request)

    def test_correct_and_known_wrong_answers_score_deterministically(self):
        record = generate_task(GenerateRequest(chart_type="bar", domain="inventory", question_type="highest", seed=17))
        correct_answer = json.dumps(record["target"])
        wrong_target = dict(record["target"])
        wrong_target["value"] += 1
        wrong_answer = json.dumps(wrong_target)
        self.assertTrue(score_answer(record, correct_answer)["correct"])
        self.assertFalse(score_answer(record, wrong_answer)["correct"])

    def test_malformed_and_missing_answers_cannot_score_as_correct(self):
        record = generate_task(GenerateRequest(chart_type="line", domain="service", question_type="trend", seed=33))
        self.assertEqual(score_answer(record, json.dumps(record["target"]))["response_status"], "correct")
        self.assertEqual(score_answer(record, "not json, but increased by 12 tickets")["response_status"], "malformed")
        self.assertEqual(score_answer(record, '{"direction":"increased","amount":"12"}') ["response_status"], "malformed")
        missing = score_answer(record, "")
        self.assertEqual(missing["response_status"], "missing")
        self.assertFalse(missing["correct"])

    def test_tied_maximum_is_rejected(self):
        with self.assertRaisesRegex(TaskValidationError, "tied"):
            _validate_generated_task(Path("unused.png"), ["North", "South", "East"], [4, 4, 2], "highest", {"category": "North", "value": 4})

    def test_small_unreadable_image_is_rejected(self):
        image_path = self.root / "small.png"
        Image.new("RGB", (100, 100), "white").save(image_path)
        with self.assertRaisesRegex(TaskValidationError, "too small"):
            _validate_generated_task(image_path, ["North", "South", "East"], [2, 3, 4], "highest", {"category": "East", "value": 4})

    def test_harbor_export_keeps_answer_out_of_agent_workspace(self):
        record = generate_task(GenerateRequest(chart_type="line", domain="service", question_type="trend", seed=33))
        task_dir = export_harbor_task(record)
        task_config = tomllib.loads((task_dir / "task.toml").read_text(encoding="utf-8"))
        self.assertEqual(task_config["schema_version"], "1.4")
        self.assertTrue((task_dir / "instruction.md").exists())
        self.assertTrue((task_dir / "environment" / "Dockerfile").exists())
        self.assertTrue((task_dir / "environment" / "workspace" / "chart.png").exists())
        self.assertTrue((task_dir / "tests" / "test.sh").exists())
        self.assertTrue((task_dir / "tests" / "reference.json").exists())
        self.assertTrue((task_dir / "solution" / "solve.sh").exists())
        workspace_files = {path.name for path in (task_dir / "environment" / "workspace").iterdir()}
        self.assertEqual(workspace_files, {"chart.png"})
        instruction = (task_dir / "instruction.md").read_text(encoding="utf-8")
        self.assertIn("/workspace/chart.png", instruction)
        self.assertNotIn("reference.json", instruction)

    def test_harbor_verifier_rewards_only_correct_structured_answers(self):
        record = generate_task(GenerateRequest(chart_type="line", domain="service", question_type="trend", seed=33))
        package = export_harbor_task(record)
        scratch = self.root / "verifier-scratch"
        workspace = scratch / "workspace"
        logs = scratch / "logs" / "reward.txt"
        workspace.mkdir(parents=True)
        verifier = package / "tests" / "verify.py"
        env = os.environ.copy()
        env.update({
            "VISTALAB_WORKSPACE_DIR": str(workspace),
            "VISTALAB_TESTS_DIR": str(package / "tests"),
            "VISTALAB_REWARD_PATH": str(logs),
        })

        def score(response: str | None) -> str:
            answer_path = workspace / "answer.json"
            if response is None:
                answer_path.unlink(missing_ok=True)
            else:
                answer_path.write_text(response, encoding="utf-8")
            subprocess.run([sys.executable, str(verifier)], check=True, capture_output=True, text=True, env=env)
            return logs.read_text(encoding="utf-8").strip()

        self.assertEqual(score(json.dumps(record["target"])), "1.0")
        wrong = dict(record["target"])
        wrong["amount"] += 1
        self.assertEqual(score(json.dumps(wrong)), "0.0")
        self.assertEqual(score("not json"), "0.0")
        self.assertEqual(score("[]"), "0.0")
        self.assertEqual(score("null"), "0.0")
        self.assertEqual(score(None), "0.0")


if __name__ == "__main__":
    unittest.main()
