import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app


class ApiWorkflowTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        root = Path(self.temp.name)
        self.patches = [
            patch("app.factory.TASKS_DIR", root / "tasks"),
            patch("app.factory.HARBOR_DIR", root / "harbor"),
            patch("app.main.HARBOR_DIR", root / "harbor"),
            patch("app.evaluation.RUNS_DIR", root / "runs"),
            patch.dict("os.environ", {"VISTALAB_MODELS_JSON": "[]", "VISTALAB_ALLOW_PERSONAL_SPEND": "false"}),
        ]
        for item in self.patches:
            item.start()
        self.client = TestClient(app)

    def tearDown(self):
        for item in reversed(self.patches):
            item.stop()
        self.temp.cleanup()

    def test_empty_state_metadata_and_models(self):
        self.assertEqual(self.client.get("/api/tasks").json(), [])
        self.assertEqual(self.client.get("/api/runs").json(), [])
        models = self.client.get("/api/models").json()
        self.assertEqual(models["models"], [])
        self.assertFalse(models["live_evaluation_available"])
        self.assertEqual(self.client.get("/api/health").status_code, 200)
        metadata = self.client.get("/api/metadata").json()
        self.assertEqual(metadata["source_repository"], "pallets/click")
        self.assertTrue(any(row["id"] == "click" for row in metadata["domains"]))

    def test_click_repository_is_an_api_task_source(self):
        response = self.client.post("/api/tasks/generate", json={
            "chart_type": "bar", "domain": "click", "question_type": "highest",
            "difficulty": "medium", "item_count": 8, "seed": 918,
        })
        self.assertEqual(response.status_code, 200, response.text)
        task = response.json()
        self.assertEqual(task["generation_settings"]["source_repository"], "pallets/click")
        self.assertEqual(task["generation_settings"]["source_commit"], "cf19179e8e2fd54c601378cec9e0d21bb12b6fb1")
        self.assertNotIn("reference_answer", task)
        self.assertNotIn("source_data", task)
        forbidden = self.client.post("/api/tasks/generate", json={
            "chart_type": "line", "domain": "click", "question_type": "trend", "seed": 1,
        })
        self.assertEqual(forbidden.status_code, 422)

    def test_generate_review_score_mock_run_and_export(self):
        response = self.client.post("/api/tasks/generate", json={
            "chart_type": "bar", "domain": "demand", "question_type": "highest",
            "difficulty": "easy", "item_count": 5, "seed": 418,
        })
        self.assertEqual(response.status_code, 200)
        task = response.json()
        task_id = task["id"]
        self.assertTrue(task["validation"]["valid"])
        self.assertNotIn("reference_answer", task)
        self.assertNotIn("source_data", task)
        self.assertEqual(self.client.get(f"/api/tasks/{task_id}/image").status_code, 200)
        # Reference answers are gated off by default; only an explicit
        # server-side opt-in enables the local review aid.
        self.assertEqual(self.client.get(f"/api/tasks/{task_id}/reference").status_code, 403)
        with patch.dict("os.environ", {"VISTALAB_ALLOW_REFERENCE_ACCESS": "true"}):
            reference = self.client.get(f"/api/tasks/{task_id}/reference").json()
        self.assertIn("reference_answer", reference)
        self.assertEqual(self.client.get("/api/tasks").json()[0]["id"], task_id)

        target = json.dumps({"category": "South", "value": 230})
        self.assertEqual(self.client.post(f"/api/tasks/{task_id}/evaluate", json={"answer": target}).json()["response_status"], "correct")
        self.assertEqual(self.client.post(f"/api/tasks/{task_id}/evaluate", json={"answer": "not json"}).json()["response_status"], "malformed")
        self.assertEqual(self.client.post(f"/api/tasks/{task_id}/evaluate", json={"answer": ""}).status_code, 422)

        run_response = self.client.post("/api/runs", json={"task_ids": [task_id], "mode": "mock"})
        self.assertEqual(run_response.status_code, 200, run_response.text)
        self.assertEqual(run_response.json()["mode"], "mock_preview")
        self.assertEqual(run_response.json()["results"], [])
        self.assertIn("No model was invoked", run_response.json()["message"])
        self.assertEqual(self.client.get("/api/runs").json()[0]["mode"], "mock_preview")

        exported = self.client.post(f"/api/tasks/{task_id}/export/harbor")
        self.assertEqual(exported.status_code, 200)
        self.assertEqual(exported.json()["status"], "exported_schema_aligned_not_run")
        self.assertEqual(len(self.client.get("/api/harbor/exports").json()), 1)

    def test_validation_errors_and_missing_resources(self):
        self.assertEqual(self.client.post("/api/tasks/generate", json={"chart_type": "pie"}).status_code, 422)
        self.assertEqual(self.client.get("/api/tasks/not-a-task/image").status_code, 404)
        self.assertEqual(self.client.get("/api/runs/unknown").status_code, 404)
        task = self.client.post("/api/tasks/generate", json={
            "chart_type": "bar", "domain": "demand", "question_type": "highest", "seed": 418,
        }).json()
        rejected_live = self.client.post("/api/runs", json={
            "task_ids": [task["id"]], "model_ids": ["unapproved"],
            "mode": "live", "confirm_usage": True, "max_cost_usd": 0,
        })
        self.assertEqual(rejected_live.status_code, 403)


if __name__ == "__main__":
    unittest.main()
