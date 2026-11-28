from __future__ import annotations

import hashlib
import json
import platform
import random
import re
import shutil
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from PIL import Image, ImageStat

from .click_source import click_module_metrics, select_click_metrics
from .schemas import GenerateRequest


DATA_DIR = Path(__file__).resolve().parents[1] / "data"
TASKS_DIR = DATA_DIR / "tasks"
HARBOR_DIR = DATA_DIR / "harbor"
GENERATOR_VERSION = "charts-1.0.0"
HARBOR_SCHEMA_VERSION = "1.4"

DOMAINS: dict[str, dict[str, Any]] = {
    "demand": {
        "title": "Weekly demand",
        "metric": "orders",
        "labels": ["North", "South", "East", "West", "Central", "Coastal", "Uptown", "Valley"],
        "color": "#2474e5",
    },
    "inventory": {
        "title": "Available inventory",
        "metric": "units",
        "labels": ["Assembly", "Cooling", "Display", "Lighting", "Network", "Power", "Storage", "Tools"],
        "color": "#0e9f83",
    },
    "service": {
        "title": "Service tickets",
        "metric": "tickets",
        "labels": ["Billing", "Delivery", "Returns", "Setup", "Support", "Warranty", "Web", "Wholesale"],
        "color": "#ee8b35",
    },
    "click": {
        "title": "Click source module size",
        "metric": "non-empty non-comment source lines",
        "labels": [],
        "color": "#52a8ff",
    },
}

PERIODS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "Next Mon"]


class TaskValidationError(ValueError):
    """Raised when a generated image/task lacks valid visible evidence."""


def _choose_question(chart_type: str, requested: str | None) -> str:
    if requested:
        if requested == "trend" and chart_type != "line":
            raise TaskValidationError("Trend questions require a line chart.")
        if requested != "trend" and chart_type != "bar":
            raise TaskValidationError("Highest and difference questions require a bar chart.")
        return requested
    return "trend" if chart_type == "line" else "highest"


def _answer_shape(question_type: str) -> dict[str, Any]:
    if question_type == "highest":
        return {
            "type": "object",
            "required": ["category", "value"],
            "properties": {"category": {"type": "string"}, "value": {"type": "integer"}},
            "additionalProperties": False,
        }
    if question_type == "difference":
        return {"type": "object", "required": ["value"], "properties": {"value": {"type": "integer"}}, "additionalProperties": False}
    return {
        "type": "object",
        "required": ["direction", "amount"],
        "properties": {"direction": {"type": "string", "enum": ["increased", "decreased"]}, "amount": {"type": "integer"}},
        "additionalProperties": False,
    }


def _make_question(
    question_type: str,
    labels: list[str],
    values: list[int],
    domain: dict[str, Any],
) -> tuple[str, str, dict[str, Any], dict[str, Any]]:
    metric = domain["metric"]
    if question_type == "highest":
        highest_value = max(values)
        winners = [index for index, value in enumerate(values) if value == highest_value]
        if len(winners) != 1:
            raise TaskValidationError("The chart has a tied maximum, so the answer is ambiguous.")
        index = winners[0]
        target = {"category": labels[index], "value": values[index]}
        evidence = {"kind": "bar_maximum", "mark_indexes": list(range(len(values))), "answer_indexes": [index]}
        answer = f"{labels[index]} — {values[index]} {metric}"
        if domain.get("repository") == "pallets/click":
            question = f"Which module has the most {metric}, and how many?"
        else:
            question = f"Which category has the highest {metric}, and what is its value?"
    elif question_type == "difference":
        ordered = sorted(range(len(values)), key=values.__getitem__, reverse=True)
        first, second = ordered[0], ordered[-1]
        if values[first] == values[second]:
            raise TaskValidationError("The selected categories have equal values; a difference question is ambiguous.")
        difference = values[first] - values[second]
        target = {"value": difference}
        evidence = {"kind": "bar_difference", "mark_indexes": [first, second], "answer_indexes": [first, second]}
        answer = f"{difference} {metric}"
        if domain.get("repository") == "pallets/click":
            question = f"How many more {metric} are in {labels[first]} than {labels[second]}?"
        else:
            question = f"How many more {metric} does {labels[first]} have than {labels[second]}?"
    else:
        delta = values[-1] - values[0]
        if delta == 0:
            raise TaskValidationError("The line chart has no net endpoint change, so this trend question is rejected.")
        direction = "increased" if delta > 0 else "decreased"
        target = {"direction": direction, "amount": abs(delta)}
        evidence = {"kind": "line_endpoint_change", "mark_indexes": [0, len(values) - 1], "answer_indexes": [0, len(values) - 1]}
        answer = f"{direction} by {abs(delta)} {metric}"
        question = f"From {labels[0]} to {labels[-1]}, did {metric} increase or decrease, and by how much?"
    return question, answer, target, evidence


def _make_values(rng: random.Random, request: GenerateRequest) -> list[int]:
    count = request.item_count
    if request.chart_type == "bar":
        if request.difficulty == "easy":
            values = rng.sample(range(30, 241), count)
        else:
            # A close ranking requires careful comparison while visible labels keep answers exact.
            top = rng.randint(125, 185)
            gaps = sorted(rng.sample(range(2, 8 * count), count - 1))
            values = [top - gap for gap in gaps] + [top]
            rng.shuffle(values)
        return values

    start = rng.randint(65, 130)
    values = [start]
    step_values = [-22, -16, -10, -6, 6, 10, 16, 22] if request.difficulty == "easy" else [-10, -8, -6, -4, 4, 6, 8, 10]
    for _ in range(1, count):
        values.append(max(10, values[-1] + rng.choice(step_values)))
    # A net endpoint change is required for a single-answer trend question.
    if values[-1] == values[0]:
        values[-1] = values[-1] + 10
    return values


def _plot(path: Path, request: GenerateRequest, labels: list[str], values: list[int], domain: dict[str, Any], title: str) -> None:
    fig, ax = plt.subplots(figsize=(9, 5.3), dpi=160)
    fig.patch.set_facecolor("#ffffff")
    ax.set_facecolor("#ffffff")
    color = domain["color"]
    if request.chart_type == "bar":
        bars = ax.bar(labels, values, color=color, width=0.62, zorder=3)
        # Values remain visible at every difficulty so every generated answer is visually grounded.
        ax.bar_label(bars, padding=5, fontsize=9, color="#46546b")
    else:
        ax.plot(labels, values, color=color, linewidth=3, marker="o", markersize=7, zorder=3)
        for x, y in zip(labels, values):
            ax.annotate(str(y), (x, y), textcoords="offset points", xytext=(0, 10), ha="center", fontsize=9, color="#46546b")
    ax.set_title(title, loc="left", fontsize=16, fontweight="bold", color="#14233f", pad=18)
    ax.set_ylabel(domain["metric"].title(), color="#68758b", labelpad=10)
    ax.grid(axis="y", color="#e8edf4", linewidth=1, zorder=0)
    ax.spines[["top", "right", "left"]].set_visible(False)
    ax.spines["bottom"].set_color("#dce3ed")
    ax.tick_params(axis="both", colors="#67758a", length=0, pad=8)
    if len(labels) > 6:
        ax.tick_params(axis="x", labelrotation=18)
    ax.margins(y=0.24)
    fig.tight_layout(pad=2.1)
    fig.savefig(path, bbox_inches="tight", facecolor=fig.get_facecolor())
    plt.close(fig)


def _validate_generated_task(
    image_path: Path,
    labels: list[str],
    values: list[int],
    question_type: str,
    target: dict[str, Any],
) -> dict[str, Any]:
    if len(labels) != len(values) or not (3 <= len(labels) <= 8):
        raise TaskValidationError("Generated chart data must contain 3–8 aligned labels and values.")
    if len(set(labels)) != len(labels):
        raise TaskValidationError("Generated chart contains duplicate category or period labels.")
    if any(not isinstance(value, int) or value <= 0 for value in values):
        raise TaskValidationError("Generated chart values must be positive whole numbers.")
    if question_type == "highest" and values.count(max(values)) != 1:
        raise TaskValidationError("The maximum value is tied; refusing to save an ambiguous task.")
    if question_type == "difference" and max(values) == min(values):
        raise TaskValidationError("The chart has no measurable difference.")
    if question_type == "trend" and values[0] == values[-1]:
        raise TaskValidationError("The line chart has no net endpoint trend.")
    if question_type == "highest" and (target.get("category") not in labels or target.get("value") != max(values)):
        raise TaskValidationError("The reference answer does not match the chart source data.")
    if question_type == "difference":
        expected_difference = max(values) - min(values)
        if target.get("value") != expected_difference:
            raise TaskValidationError("The reference difference does not match the chart source data.")
    if question_type == "trend" and target.get("amount") != abs(values[-1] - values[0]):
        raise TaskValidationError("The reference trend answer does not match the chart endpoints.")
    if question_type == "trend":
        expected_direction = "increased" if values[-1] > values[0] else "decreased"
        if target.get("direction") != expected_direction:
            raise TaskValidationError("The reference trend direction does not match the chart endpoints.")
    try:
        with Image.open(image_path) as image:
            image.load()
            width, height = image.size
            variation = sum(ImageStat.Stat(image.convert("RGB")).stddev) / 3
    except Exception as error:
        raise TaskValidationError(f"Rendered image could not be decoded: {error}") from error
    if width < 1000 or height < 550:
        raise TaskValidationError(f"Rendered image is too small to read ({width}×{height}).")
    if variation < 8:
        raise TaskValidationError("Rendered image has too little visual information to support a question.")
    return {"valid": True, "image_width": width, "image_height": height, "visible_values": True, "unique_answer": True}


def _canonical_json(data: dict[str, Any]) -> str:
    return json.dumps(data, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def generate_task(request: GenerateRequest) -> dict[str, Any]:
    if request.domain == "click" and (request.chart_type != "bar" or request.question_type == "trend"):
        raise TaskValidationError("Click repository tasks use bar charts with maximum or difference questions.")
    question_type = _choose_question(request.chart_type, request.question_type)
    seed = request.seed if request.seed is not None else random.SystemRandom().randrange(0, 4_294_967_296)
    click_rows: list[dict[str, object]] | None = None
    click_commit: str | None = None
    if request.domain == "click":
        click_rows, click_commit = click_module_metrics()
        domain = {**DOMAINS["click"], "repository": "pallets/click", "labels": [str(row["label"]) for row in click_rows]}
    else:
        domain = DOMAINS[request.domain]
    settings = {
        "generator_version": GENERATOR_VERSION,
        "python_version": platform.python_version(),
        "renderer_version": matplotlib.__version__,
        "chart_type": request.chart_type,
        "domain": request.domain,
        "question_type": question_type,
        "difficulty": request.difficulty,
        "item_count": request.item_count,
        "seed": seed,
        "source_repository": "pallets/click" if click_rows is not None else None,
        "source_commit": click_commit,
        "render_settings": {
            "profile": "white-background-labelled-v1",
            "figure_size_inches": [9, 5.3],
            "dpi": 160,
            "value_labels": True,
            "color": DOMAINS[request.domain]["color"],
        },
    }
    task_id = hashlib.sha256(_canonical_json(settings).encode("utf-8")).hexdigest()[:24]
    rng = random.Random(seed)
    if request.chart_type == "bar":
        if click_rows is not None:
            selected_rows = select_click_metrics(click_rows, request.item_count, request.difficulty, rng)
            labels = [str(row["label"]) for row in selected_rows]
            values = [int(row["value"]) for row in selected_rows]
        else:
            selected_rows = None
            labels = rng.sample(domain["labels"], request.item_count)
            values = _make_values(rng, request)
        title = domain["title"]
    else:
        selected_rows = None
        labels = PERIODS[: request.item_count]
        values = _make_values(rng, request)
        title = f"{domain['title']} by day"
    question, answer, target, evidence = _make_question(question_type, labels, values, domain)
    output_dir = TASKS_DIR / task_id
    output_dir.mkdir(parents=True, exist_ok=True)
    image_path = output_dir / "chart.png"
    try:
        _plot(image_path, request, labels, values, domain, title)
        validation = _validate_generated_task(image_path, labels, values, question_type, target)
        image_hash = hashlib.sha256(image_path.read_bytes()).hexdigest()
        public_record = {
            "id": task_id,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "family": "repository-derived-visual-chart" if click_rows is not None else "synthetic-operations-chart",
            "family_version": "1.0.0",
            "category": request.domain,
            "chart_type": request.chart_type,
            "difficulty": request.difficulty,
            "question_type": question_type,
            "seed": seed,
            "generation_settings": settings,
            "question": question,
            "answer_schema": _answer_shape(question_type),
            "image_file": "chart.png",
            "image_sha256": image_hash,
            "validation": validation,
        }
        private_record = {
            "reference_answer": answer,
            "target": target,
            "source_data": selected_rows if selected_rows is not None else [{"label": label, "value": value} for label, value in zip(labels, values)],
            "metric": domain["metric"],
            "source_repository": "pallets/click" if click_rows is not None else None,
            "source_commit": click_commit,
            "evidence": {
                **evidence,
                "visible_evidence": [
                    {"label": label, "value": value, "unit": domain["metric"]}
                    for label, value in zip(labels, values)
                ],
            },
        }
        (output_dir / "task.json").write_text(json.dumps(public_record, indent=2), encoding="utf-8")
        (output_dir / "reference.json").write_text(json.dumps(private_record, indent=2), encoding="utf-8")
        return {**public_record, **private_record, "_task_dir": str(output_dir), "_image_file": str(image_path)}
    except Exception:
        shutil.rmtree(output_dir, ignore_errors=True)
        raise


def _load_task_dir(task_dir: Path) -> dict[str, Any] | None:
    try:
        public_record = json.loads((task_dir / "task.json").read_text(encoding="utf-8"))
        private_record = json.loads((task_dir / "reference.json").read_text(encoding="utf-8"))
        return {**public_record, **private_record, "_task_dir": str(task_dir), "_image_file": str(task_dir / public_record["image_file"])}
    except (json.JSONDecodeError, OSError, KeyError):
        return None


def list_tasks() -> list[dict[str, Any]]:
    TASKS_DIR.mkdir(parents=True, exist_ok=True)
    tasks = [record for directory in TASKS_DIR.iterdir() if directory.is_dir() if (record := _load_task_dir(directory)) is not None]
    return sorted(tasks, key=lambda item: item["created_at"], reverse=True)


def get_task(task_id: str) -> dict[str, Any] | None:
    if not re.fullmatch(r"[0-9a-f]{24}", task_id):
        return None
    return _load_task_dir(TASKS_DIR / task_id)


def public_task(record: dict[str, Any]) -> dict[str, Any]:
    return {key: value for key, value in record.items() if key not in {"reference_answer", "target", "source_data", "metric", "evidence", "_task_dir", "_image_file"}}


def _parse_structured_answer(answer: str) -> dict[str, Any] | None:
    try:
        parsed = json.loads(answer)
    except json.JSONDecodeError:
        return None
    return parsed if isinstance(parsed, dict) else None


def score_answer(record: dict[str, Any], answer: str) -> dict[str, Any]:
    expected = record["target"]
    if not isinstance(answer, str) or not answer.strip():
        response_status = "missing"
        correct = False
    else:
        parsed = _parse_structured_answer(answer)
        if parsed is None:
            response_status = "malformed"
            correct = False
        elif record["question_type"] == "highest":
            schema_valid = set(parsed) == {"category", "value"} and isinstance(parsed.get("category"), str) and type(parsed.get("value")) is int
            if not schema_valid:
                response_status = "malformed"
                correct = False
            else:
                correct = parsed["category"].strip().casefold() == expected["category"].casefold() and parsed["value"] == expected["value"]
                response_status = "correct" if correct else "incorrect"
        elif record["question_type"] == "difference":
            schema_valid = set(parsed) == {"value"} and type(parsed.get("value")) is int
            if not schema_valid:
                response_status = "malformed"
                correct = False
            else:
                correct = parsed["value"] == expected["value"]
                response_status = "correct" if correct else "incorrect"
        else:
            schema_valid = set(parsed) == {"direction", "amount"} and isinstance(parsed.get("direction"), str) and type(parsed.get("amount")) is int
            if not schema_valid:
                response_status = "malformed"
                correct = False
            else:
                correct = parsed["direction"].strip().casefold() == expected["direction"] and parsed["amount"] == expected["amount"]
                response_status = "correct" if correct else "incorrect"
    return {
        "correct": bool(correct),
        "score": 1.0 if correct else 0.0,
        "response_status": response_status,
        "submitted_answer": answer,
        "reference_answer": record["reference_answer"],
        "scoring_method": "deterministic structured comparison against private chart source data",
    }


def export_harbor_task(record: dict[str, Any]) -> Path:
    task_dir = HARBOR_DIR / record["id"]
    environment_dir = task_dir / "environment"
    workspace_dir = environment_dir / "workspace"
    tests_dir = task_dir / "tests"
    solution_dir = task_dir / "solution"
    for path in (workspace_dir, tests_dir, solution_dir):
        path.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(record["_image_file"], workspace_dir / "chart.png")
    output_schema = _answer_shape(record["question_type"])
    instruction = f"""# Visual chart reading task

Inspect `/workspace/chart.png` and answer the question using only visible evidence in the image.

{record['question']}

Write exactly one JSON object to `/workspace/answer.json` that follows this JSON Schema:

```json
{json.dumps(output_schema, indent=2)}
```

Use an integer for numeric fields. For direction, write `increased` or `decreased`. Do not include extra keys or explanation text.
"""
    (task_dir / "instruction.md").write_text(instruction, encoding="utf-8")
    reference = {
        "question_type": record["question_type"],
        "target": record["target"],
        "reference_answer": record["reference_answer"],
        "source_data": record["source_data"],
        "source_repository": record.get("source_repository"),
        "source_commit": record.get("source_commit"),
    }
    (tests_dir / "reference.json").write_text(json.dumps(reference, indent=2), encoding="utf-8")
    (tests_dir / "verify.py").write_text(_harbor_verifier_source(), encoding="utf-8")
    test_script = tests_dir / "test.sh"
    test_script.write_text("#!/bin/sh\nset -eu\npython3 /tests/verify.py\n", encoding="utf-8")
    (environment_dir / "Dockerfile").write_text(
        "FROM python:3.11-slim\nWORKDIR /workspace\nCOPY workspace/ /workspace/\nRUN mkdir -p /logs/verifier\nCMD [\"sleep\", \"infinity\"]\n",
        encoding="utf-8",
    )
    oracle = json.dumps(record["target"], ensure_ascii=True, separators=(",", ":"))
    solution_script = solution_dir / "solve.sh"
    solution_script.write_text(
        "#!/bin/sh\nset -eu\ncat > /workspace/answer.json <<'VISTALAB_ANSWER'\n" + oracle + "\nVISTALAB_ANSWER\n",
        encoding="utf-8",
    )
    for script in (test_script, solution_script):
        try:
            script.chmod(0o755)
        except OSError:
            pass
    task_kind = "click-source-visual" if record["category"] == "click" else "ops-chart"
    task_name = f"vizu/{task_kind}-{record['id']}"
    task_description = (
        "Visual question over module metrics from the pinned pallets/click source tree."
        if record["category"] == "click"
        else f"Synthetic {record['chart_type']} chart question for operations analytics."
    )
    task_toml = f'''schema_version = "{HARBOR_SCHEMA_VERSION}"

[task]
name = "{task_name}"
version = "1.0.0"
description = "{task_description}"
keywords = ["visual-understanding", "charts", "{record['category']}"]

[metadata]
difficulty = "{record['difficulty']}"
category = "visual-understanding"
tags = ["{record['chart_type']}", "{record['question_type']}", "{record['category']}"]

[agent]
timeout_sec = 300.0

[verifier]
timeout_sec = 120.0

[environment]
build_timeout_sec = 600.0
cpus = 1
memory_mb = 1024
storage_mb = 2048
network_mode = "no-network"
'''
    (task_dir / "task.toml").write_text(task_toml, encoding="utf-8")
    readme = f'''# Harbor visual task: {task_name}

This task asks an agent to answer a question from a visual chart. The chart is generated from {"the pinned pallets/click source tree" if record['category'] == "click" else "synthetic operations data"}; the answer key is computed independently and is only present in the verifier and Oracle solution paths.

## Harbor version and setup

Target schema: Harbor {HARBOR_SCHEMA_VERSION} (Harbor CLI 0.25.x). Install with `python -m pip install "harbor==0.25.*"` and ensure Docker is running. Check the installed CLI using `harbor --version`.

## Run

```bash
harbor run -p "{task_dir.as_posix()}" -a oracle
```

Oracle reward should be `1.0`. For a vision-capable agent supported by the installation:

```bash
harbor run -p "{task_dir.as_posix()}" -a <agent_name> -m "<provider/model>"
```

No paid provider call is made by exporting or running the Oracle. Replace placeholders only after organizer access and a spend limit are configured.

## Layout

- `instruction.md`: model-facing question and required JSON response format.
- `environment/workspace/chart.png`: model-visible chart image.
- `tests/reference.json`: verifier-only answer, source data, and task type.
- `tests/verify.py` and `tests/test.sh`: deterministic verifier writing Harbor's reward file.
- `solution/solve.sh`: Oracle answer used to check solvability.

The organizer has not confirmed that Harbor is required for Track 2. This bundle follows the Harbor 0.25.x task format; confirm the visual-task agent/image contract before submission.
'''
    (task_dir / "README.md").write_text(readme, encoding="utf-8")
    (task_dir / "generation.json").write_text(
        json.dumps({"task_id": record["id"], "image_sha256": record["image_sha256"], "generation_settings": record["generation_settings"], "validation": record["validation"]}, indent=2),
        encoding="utf-8",
    )
    return task_dir


def _harbor_verifier_source() -> str:
    return '''import json
import os
from pathlib import Path

answer_path = Path(os.environ.get("VISTALAB_WORKSPACE_DIR", "/workspace")) / "answer.json"
reference_path = Path(os.environ.get("VISTALAB_TESTS_DIR", "/tests")) / "reference.json"
reward_path = Path(os.environ.get("VISTALAB_REWARD_PATH", "/logs/verifier/reward.txt"))
reward_path.parent.mkdir(parents=True, exist_ok=True)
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
        correct = schema_valid and response["category"].strip().casefold() == expected["category"].casefold() and response["value"] == expected["value"]
    elif kind == "difference":
        schema_valid = set(response) == {"value"} and type(response.get("value")) is int
        correct = schema_valid and response["value"] == expected["value"]
    else:
        schema_valid = set(response) == {"direction", "amount"} and isinstance(response.get("direction"), str) and type(response.get("amount")) is int
        correct = schema_valid and response["direction"].strip().casefold() == expected["direction"].casefold() and response["amount"] == expected["amount"]
    reward = 1.0 if correct else 0.0
    if isinstance(response, dict):
        message = "correct" if correct else "incorrect or malformed structured answer"
except FileNotFoundError:
    message = "missing response"
except (OSError, ValueError, KeyError, TypeError) as error:
    message = "malformed response or verifier data"
reward_path.write_text(f"{reward:.1f}\\n", encoding="utf-8")
print(message)
'''
