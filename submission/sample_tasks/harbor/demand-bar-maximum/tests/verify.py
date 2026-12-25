import json
import os
from pathlib import Path

answer_path = Path(os.environ.get("VISTALAB_WORKSPACE_DIR", "/workspace")) / "answer.json"
reference_path = Path(os.environ.get("VISTALAB_TESTS_DIR", "/tests")) / "reference.json"
reward_path = Path(os.environ.get("VISTALAB_REWARD_PATH", "/logs/verifier/reward.txt"))
reward_path.parent.mkdir(parents=True, exist_ok=True)
# Fail closed: overwrite any stale reward from a previous run before doing
# anything that could crash, so a malformed/tampered answer can never
# inherit an earlier 1.0.
reward_path.write_text("0.0\n", encoding="utf-8")
reward = 0.0
message = "missing response"
try:
    response = json.loads(answer_path.read_text(encoding="utf-8"))
    reference = json.loads(reference_path.read_text(encoding="utf-8"))
    expected = reference["target"]
    kind = reference["question_type"]
    if not isinstance(response, dict):
        correct = False
        message = "malformed response: expected a JSON object"
    elif kind == "highest":
        schema_valid = set(response) == {"category", "value"} and isinstance(response.get("category"), str) and type(response.get("value")) is int
        correct = schema_valid and isinstance(expected.get("category"), str) and response["category"].strip().casefold() == expected["category"].casefold() and response["value"] == expected.get("value")
    elif kind == "difference":
        schema_valid = set(response) == {"value"} and type(response.get("value")) is int
        correct = schema_valid and response["value"] == expected.get("value")
    else:
        schema_valid = set(response) == {"direction", "amount"} and isinstance(response.get("direction"), str) and type(response.get("amount")) is int
        correct = schema_valid and isinstance(expected.get("direction"), str) and response["direction"].strip().casefold() == expected["direction"].casefold() and response["amount"] == expected.get("amount")
    reward = 1.0 if correct else 0.0
    if isinstance(response, dict):
        message = "correct" if correct else "incorrect or malformed structured answer"
except FileNotFoundError:
    message = "missing response"
except Exception:
    message = "malformed response or verifier data"
reward_path.write_text(f"{reward:.1f}\n", encoding="utf-8")
print(message)
