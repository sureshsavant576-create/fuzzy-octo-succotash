"""Generate deterministic, reviewable sample charts and Harbor task bundles."""

from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from app.factory import export_harbor_task, generate_task
from app.schemas import GenerateRequest


REPO_DIR = BACKEND_DIR.parent
OUTPUT_DIR = REPO_DIR / "submission" / "sample_tasks"

SAMPLES = [
    {
        "slug": "demand-bar-maximum",
        "request": GenerateRequest(chart_type="bar", domain="demand", question_type="highest", difficulty="easy", item_count=5, seed=418),
    },
    {
        "slug": "inventory-bar-difference",
        "request": GenerateRequest(chart_type="bar", domain="inventory", question_type="difference", difficulty="medium", item_count=6, seed=712),
    },
    {
        "slug": "service-line-trend",
        "request": GenerateRequest(chart_type="line", domain="service", question_type="trend", difficulty="medium", item_count=7, seed=33),
    },
    {
        "slug": "click-module-size",
        "request": GenerateRequest(chart_type="bar", domain="click", question_type="highest", difficulty="medium", item_count=8, seed=918),
    },
]


def replace_copy(source: Path, destination: Path) -> None:
    if destination.exists():
        shutil.rmtree(destination)
    shutil.copytree(source, destination)


def main() -> None:
    source_root = OUTPUT_DIR / "source"
    harbor_root = OUTPUT_DIR / "harbor"
    source_root.mkdir(parents=True, exist_ok=True)
    harbor_root.mkdir(parents=True, exist_ok=True)
    manifest = []

    for sample in SAMPLES:
        record = generate_task(sample["request"])
        task_id = record["id"]
        task_dir = Path(record["_task_dir"])
        package_dir = export_harbor_task(record)
        replace_copy(task_dir, source_root / sample["slug"])
        replace_copy(package_dir, harbor_root / sample["slug"])
        manifest.append({
            "slug": sample["slug"],
            "task_id": task_id,
            "chart_type": record["chart_type"],
            "category": record["category"],
            "question_type": record["question_type"],
            "difficulty": record["difficulty"],
            "seed": record["seed"],
            "question": record["question"],
            "reference_answer": record["reference_answer"],
            "image_sha256": record["image_sha256"],
            "validation": record["validation"],
            "generation_settings": record["generation_settings"],
        })

    (OUTPUT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    (OUTPUT_DIR / "README.md").write_text(
        "# Deterministic sample visual tasks\n\n"
        "These samples were generated locally by `backend/scripts/generate_handoff_samples.py`. "
        "The manifest records the seed, settings, question, reference answer, and image hash for human review only: "
        "the seed deterministically regenerates the answer, so the manifest and the `source/` examples (which include "
        "a separate `reference.json`) must never be passed to an evaluated model. "
        "Each Harbor folder keeps only the chart under `environment/workspace/` (the agent-visible input), "
        "verifier data under `tests/`, and a seed-free `generation.json` at the package root.\n\n"
        "The Click sample uses the read-only `pallets/click` checkout pinned at commit `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1`; its module line counts drive a visual bar-chart question. The other samples use synthetic operations data.\n\n"
        "These are task examples, not model evaluation results. No model was called to create them.\n",
        encoding="utf-8",
    )
    print(f"Generated {len(manifest)} sample tasks in {OUTPUT_DIR}")
    for item in manifest:
        print(f"{item['slug']}: {item['task_id']} seed={item['seed']} image={item['image_sha256']}")


if __name__ == "__main__":
    main()
