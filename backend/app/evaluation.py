from __future__ import annotations

import base64
import json
import os
import re
import threading
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx

from .factory import DATA_DIR, get_task, score_answer


RUNS_DIR = DATA_DIR / "runs"
PROMPT_VERSION = "visual-chart-json-v1"
_lock = threading.RLock()


class EvaluationError(ValueError):
    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.status_code = status_code


def _parse_model_registry() -> list[dict[str, Any]]:
    raw = os.getenv("VISTALAB_MODELS_JSON", "[]")
    try:
        entries = json.loads(raw)
    except json.JSONDecodeError as error:
        raise EvaluationError("Server model registry is invalid JSON.", 500) from error
    if not isinstance(entries, list):
        raise EvaluationError("Server model registry must be a JSON array.", 500)
    registry: list[dict[str, Any]] = []
    seen: set[str] = set()
    for item in entries:
        if not isinstance(item, dict):
            continue
        model_id = item.get("id")
        provider = item.get("provider")
        model_name = item.get("model")
        if not all(isinstance(value, str) and value.strip() for value in (model_id, provider, model_name)):
            continue
        if model_id in seen or provider not in {"openai_compatible", "anthropic_messages"}:
            continue
        if not item.get("approved", False) or not item.get("enabled", True):
            continue
        seen.add(model_id)
        registry.append(item)
    return registry


def _resolved_env(config: dict[str, Any], key: str) -> str:
    env_name = config.get(key)
    return os.getenv(env_name, "").strip() if isinstance(env_name, str) and env_name else ""


def _model_ready(config: dict[str, Any]) -> tuple[bool, str]:
    endpoint = _resolved_env(config, "endpoint_env")
    if not endpoint:
        return False, "endpoint_not_configured"
    if not (endpoint.startswith("https://") or endpoint.startswith("http://localhost") or endpoint.startswith("http://127.0.0.1")):
        return False, "endpoint_must_use_https_or_loopback_http"
    credential_name = config.get("api_key_env")
    if credential_name and not os.getenv(str(credential_name), "").strip():
        return False, "credential_not_configured"
    if not isinstance(config.get("max_cost_per_call_usd"), (int, float)) or float(config["max_cost_per_call_usd"]) < 0:
        return False, "per_call_cost_ceiling_required"
    if int(config.get("max_output_tokens", 256)) < 1:
        return False, "invalid_output_token_limit"
    return True, "ready"


def list_models() -> dict[str, Any]:
    models = []
    for config in _parse_model_registry():
        ready, reason = _model_ready(config)
        billing_source = str(config.get("billing_source", "organizer_credits"))
        personal_allowed = os.getenv("VISTALAB_ALLOW_PERSONAL_SPEND", "false").casefold() == "true"
        if billing_source == "personal" and not personal_allowed:
            ready, reason = False, "personal_spend_disabled"
        models.append({
            "id": config["id"],
            "label": str(config.get("label", config["model"])),
            "provider": str(config.get("display_provider", config["provider"])),
            "model": config["model"],
            "billing_source": billing_source,
            "max_cost_per_call_usd": float(config.get("max_cost_per_call_usd", 0)),
            "ready": ready,
            "disabled_reason": None if ready else reason,
        })
    return {
        "models": models,
        "live_evaluation_available": any(model["ready"] for model in models),
        "personal_spend_enabled": os.getenv("VISTALAB_ALLOW_PERSONAL_SPEND", "false").casefold() == "true",
        "max_run_calls": int(os.getenv("VISTALAB_MAX_RUN_CALLS", "20")),
    }


def _public_run(run: dict[str, Any], summary: bool = False) -> dict[str, Any]:
    if not summary:
        return run
    results = run.get("results", [])
    scored = [result for result in results if result.get("score") is not None]
    successful = [result for result in scored if not result.get("error")]
    usage = [result.get("usage") for result in results if result.get("usage")]
    input_values = [item.get("input_tokens") for item in usage if item.get("input_tokens") is not None]
    output_values = [item.get("output_tokens") for item in usage if item.get("output_tokens") is not None]
    return {
        "id": run["id"],
        "mode": run["mode"],
        "status": run["status"],
        "created_at": run["created_at"],
        "finished_at": run.get("finished_at"),
        "model_ids": run.get("model_ids", []),
        "task_ids": run.get("task_ids", []),
        "result_count": len(results),
        "scored_count": len(scored),
        "error_count": sum(1 for result in results if result.get("error")),
        "accuracy": sum(1 for result in successful if result["score"]["correct"]) / len(successful) if successful else None,
        "usage": {
            "input_tokens": sum(input_values) if input_values else None,
            "output_tokens": sum(output_values) if output_values else None,
            "cost_usd": sum(item["cost_usd"] for item in usage if item.get("cost_usd") is not None) if any(item.get("cost_usd") is not None for item in usage) else None,
        },
        "message": run.get("message"),
    }


def list_runs() -> list[dict[str, Any]]:
    RUNS_DIR.mkdir(parents=True, exist_ok=True)
    runs = []
    for path in RUNS_DIR.glob("*.json"):
        try:
            run = json.loads(path.read_text(encoding="utf-8"))
            if run.get("mode") in {"live", "mock_preview"}:
                runs.append(_public_run(run, summary=True))
        except (OSError, json.JSONDecodeError, KeyError):
            continue
    return sorted(runs, key=lambda item: item["created_at"], reverse=True)


def get_run(run_id: str) -> dict[str, Any] | None:
    if not re.fullmatch(r"[0-9a-f]{32}", run_id):
        return None
    path = RUNS_DIR / f"{run_id}.json"
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def public_run_detail(run: dict[str, Any]) -> dict[str, Any]:
    """Return run results without private reference answers or scorer internals."""
    public = dict(run)
    results = []
    for item in run.get("results", []):
        result = dict(item)
        score = result.get("score")
        if isinstance(score, dict):
            public_score = dict(score)
            for private_field in ("reference_answer", "submitted_answer", "scoring_method"):
                public_score.pop(private_field, None)
            result["score"] = public_score
        results.append(result)
    public["results"] = results
    return public


def _save_run(run: dict[str, Any]) -> None:
    RUNS_DIR.mkdir(parents=True, exist_ok=True)
    temp_path = RUNS_DIR / f".{run['id']}.tmp"
    final_path = RUNS_DIR / f"{run['id']}.json"
    temp_path.write_text(json.dumps(run, indent=2), encoding="utf-8")
    temp_path.replace(final_path)


def create_run(payload: dict[str, Any]) -> dict[str, Any]:
    mode = payload.get("mode", "live")
    task_ids = list(dict.fromkeys(payload.get("task_ids", [])))
    model_ids = list(dict.fromkeys(payload.get("model_ids", [])))
    if not task_ids:
        raise EvaluationError("Select at least one task.")
    tasks = []
    for task_id in task_ids:
        task = get_task(task_id)
        if task is None:
            raise EvaluationError(f"Task {task_id} is unavailable.", 404)
        tasks.append(task)
    run_id = uuid.uuid4().hex
    created_at = datetime.now(timezone.utc).isoformat()
    if mode == "mock":
        run = {
            "id": run_id,
            "mode": "mock_preview",
            "status": "mock_preview",
            "created_at": created_at,
            "finished_at": created_at,
            "model_ids": [],
            "task_ids": task_ids,
            "results": [],
            "usage": {"input_tokens": None, "output_tokens": None, "cost_usd": None},
            "message": "Preview only. No model was invoked and no response or score was generated.",
        }
        with _lock:
            _save_run(run)
        return run
    if mode != "live":
        raise EvaluationError("Mode must be 'live' or 'mock'.")
    if not model_ids:
        raise EvaluationError("Select at least one configured model.")
    if not payload.get("confirm_usage", False):
        raise EvaluationError("Confirm the usage and spend summary before starting this run.", 409)

    registry = {config["id"]: config for config in _parse_model_registry()}
    selected = []
    for model_id in model_ids:
        config = registry.get(model_id)
        if config is None:
            raise EvaluationError(f"Model {model_id} is not in the server-approved model list.", 403)
        ready, reason = _model_ready(config)
        personal = str(config.get("billing_source", "organizer_credits")) == "personal"
        if personal and os.getenv("VISTALAB_ALLOW_PERSONAL_SPEND", "false").casefold() != "true":
            raise EvaluationError("Personal-account spend is disabled on this server.", 403)
        if not ready:
            raise EvaluationError(f"Model {model_id} is not ready: {reason}.", 409)
        selected.append(config)

    calls = len(tasks) * len(selected)
    max_run_calls = int(os.getenv("VISTALAB_MAX_RUN_CALLS", "20"))
    if calls > max_run_calls or calls > int(payload.get("max_calls", max_run_calls)):
        raise EvaluationError(f"This run requires {calls} calls, above the configured call limit.", 409)
    projected_cost = sum(float(config["max_cost_per_call_usd"]) for config in selected) * len(tasks)
    user_cap = payload.get("max_cost_usd")
    if user_cap is None or float(user_cap) < projected_cost:
        raise EvaluationError(f"Set a run cost ceiling of at least ${projected_cost:.4f} to cover the configured per-call ceilings.", 409)

    run = {
        "id": run_id,
        "mode": "live",
        "status": "queued",
        "created_at": created_at,
        "finished_at": None,
        "model_ids": model_ids,
        "task_ids": task_ids,
        "prompt_version": PROMPT_VERSION,
        "call_limit": calls,
        "max_cost_usd": float(user_cap),
        "projected_max_cost_usd": projected_cost,
        "results": [],
        "usage": {"input_tokens": None, "output_tokens": None, "cost_usd": None},
        "message": None,
    }
    with _lock:
        _save_run(run)
    return {**run, "_selected_models": selected, "_tasks": tasks}


def _prompt(task: dict[str, Any]) -> tuple[str, str]:
    system = (
        "Read the provided synthetic operations chart and answer the question using only visible chart evidence. "
        "Return exactly one JSON object matching the supplied JSON Schema. Do not add explanation or extra keys."
    )
    user = f"Question: {task['question']}\n\nRequired JSON Schema:\n{json.dumps(task['answer_schema'], separators=(',', ':'))}"
    return system, user


def _safe_response_text(value: str, secret: str | None) -> str:
    if secret:
        value = value.replace(secret, "[REDACTED]")
    value = re.sub(r"(?i)(api[_-]?key|authorization)\s*[:=]\s*[^\s,;]+", r"\1=[REDACTED]", value)
    return value[:12000]


def _image_bytes(task: dict[str, Any]) -> str:
    return base64.b64encode(Path(task["_image_file"]).read_bytes()).decode("ascii")


def _provider_call(config: dict[str, Any], task: dict[str, Any]) -> dict[str, Any]:
    endpoint = _resolved_env(config, "endpoint_env")
    api_key_env = str(config.get("api_key_env", ""))
    api_key = os.getenv(api_key_env, "").strip() if api_key_env else ""
    system, user = _prompt(task)
    image = _image_bytes(task)
    model_name = config["model"]
    max_tokens = int(config.get("max_output_tokens", 256))
    timeout = httpx.Timeout(float(config.get("timeout_sec", 90)))
    started = time.perf_counter()
    try:
        with httpx.Client(timeout=timeout) as client:
            if config["provider"] == "openai_compatible":
                headers = {"Content-Type": "application/json"}
                if api_key:
                    headers["Authorization"] = f"Bearer {api_key}"
                body = {
                    "model": model_name,
                    "max_tokens": max_tokens,
                    "temperature": 0,
                    "messages": [
                        {"role": "system", "content": system},
                        {"role": "user", "content": [
                            {"type": "text", "text": user},
                            {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{image}"}},
                        ]},
                    ],
                }
                response = client.post(endpoint, headers=headers, json=body)
                response.raise_for_status()
                data = response.json()
                content = data["choices"][0]["message"]["content"]
                if isinstance(content, list):
                    content = "".join(part.get("text", "") for part in content if isinstance(part, dict))
                usage_data = data.get("usage") or {}
                usage = {
                    "input_tokens": usage_data.get("prompt_tokens"),
                    "output_tokens": usage_data.get("completion_tokens"),
                    "cost_usd": None,
                    "cost_basis": None,
                }
                response_id = data.get("id")
            else:
                headers = {"Content-Type": "application/json", "anthropic-version": str(config.get("api_version", "2023-06-01"))}
                if api_key:
                    headers["x-api-key"] = api_key
                body = {
                    "model": model_name,
                    "max_tokens": max_tokens,
                    "temperature": 0,
                    "system": system,
                    "messages": [{"role": "user", "content": [
                        {"type": "text", "text": user},
                        {"type": "image", "source": {"type": "base64", "media_type": "image/png", "data": image}},
                    ]}],
                }
                response = client.post(endpoint, headers=headers, json=body)
                response.raise_for_status()
                data = response.json()
                content = "".join(part.get("text", "") for part in data.get("content", []) if isinstance(part, dict) and part.get("type") == "text")
                usage_data = data.get("usage") or {}
                usage = {
                    "input_tokens": usage_data.get("input_tokens"),
                    "output_tokens": usage_data.get("output_tokens"),
                    "cost_usd": None,
                    "cost_basis": None,
                }
                response_id = data.get("id")
        cost = None
        if usage.get("input_tokens") is not None and usage.get("output_tokens") is not None:
            input_rate = config.get("input_usd_per_1k_tokens")
            output_rate = config.get("output_usd_per_1k_tokens")
            if input_rate is not None and output_rate is not None:
                cost = (usage["input_tokens"] * float(input_rate) + usage["output_tokens"] * float(output_rate)) / 1000
        usage["cost_usd"] = cost
        usage["cost_basis"] = "calculated_from_configured_token_rates" if cost is not None else None
        return {
            "response": _safe_response_text(str(content), api_key),
            "response_id": response_id,
            "usage": usage,
            "latency_ms": round((time.perf_counter() - started) * 1000),
        }
    except httpx.TimeoutException:
        raise RuntimeError("provider request timed out") from None
    except httpx.HTTPStatusError as error:
        raise RuntimeError(f"provider request failed with HTTP {error.response.status_code}") from None
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError):
        raise RuntimeError("provider request returned an invalid response") from None


def execute_run(run_id: str, selected_models: list[dict[str, Any]], tasks: list[dict[str, Any]]) -> None:
    run = get_run(run_id)
    if run is None:
        return
    run["status"] = "running"
    run["started_at"] = datetime.now(timezone.utc).isoformat()
    _save_run(run)
    for task in tasks:
        for config in selected_models:
            result = {
                "task_id": task["id"],
                "model_id": config["id"],
                "model": config["model"],
                "provider": str(config.get("display_provider", config["provider"])),
                "response": None,
                "score": None,
                "error": None,
                "latency_ms": None,
                "usage": None,
            }
            try:
                output = _provider_call(config, task)
                result.update(output)
                result["score"] = score_answer(task, output["response"])
            except Exception as error:
                result["error"] = str(error) if isinstance(error, RuntimeError) else "evaluation failed unexpectedly"
            run["results"].append(result)
            usage = result.get("usage") or {}
            for key in ("input_tokens", "output_tokens"):
                if usage.get(key) is not None:
                    run["usage"][key] = (run["usage"].get(key) or 0) + int(usage[key])
            if usage.get("cost_usd") is not None:
                run["usage"]["cost_usd"] = (run["usage"].get("cost_usd") or 0.0) + float(usage["cost_usd"])
            _save_run(run)
    successes = sum(1 for result in run["results"] if result.get("score") is not None and not result.get("error"))
    failures = len(run["results"]) - successes
    run["status"] = "complete" if failures == 0 else "partial" if successes else "failed"
    run["finished_at"] = datetime.now(timezone.utc).isoformat()
    _save_run(run)
