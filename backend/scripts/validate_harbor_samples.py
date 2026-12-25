"""Validate bundled sample package manifests with Harbor's own 0.25 schema."""

from __future__ import annotations

import json
from pathlib import Path

from harbor.models.task.config import TaskConfig


REPO_DIR = Path(__file__).resolve().parents[2]
SAMPLE_ROOT = REPO_DIR / "submission" / "sample_tasks" / "harbor"
REQUIRED = (
    "task.toml",
    "instruction.md",
    "environment/Dockerfile",
    "environment/workspace/chart.png",
    "tests/test.sh",
    "tests/verify.py",
    "tests/reference.json",
    "solution/solve.sh",
)


def main() -> None:
    packages = sorted(path for path in SAMPLE_ROOT.iterdir() if path.is_dir())
    if not packages:
        raise SystemExit("No Harbor sample packages found.")
    for package in packages:
        missing = [relative for relative in REQUIRED if not (package / relative).is_file()]
        if missing:
            raise SystemExit(f"{package.name}: missing files: {', '.join(missing)}")
        config = TaskConfig.model_validate_toml((package / "task.toml").read_text(encoding="utf-8"))
        visible = package / "environment" / "workspace"
        # Recursive: an answer file nested in a subdirectory of the agent
        # workspace is still agent-visible, so a top-level listing is not
        # a leakage check.
        visible_files = {
            path.relative_to(visible).as_posix()
            for path in visible.rglob("*") if path.is_file()
        }
        if visible_files != {"chart.png"}:
            raise SystemExit(f"{package.name}: unexpected agent-visible files: {sorted(visible_files)}")
        instruction = (package / "instruction.md").read_text(encoding="utf-8")
        if "reference.json" in instruction or "source_data" in instruction:
            raise SystemExit(f"{package.name}: private answer data is referenced by the instruction")
        # The seed deterministically regenerates the answer; it must not
        # ship in the package root, and the README must not embed the
        # exporter's absolute local path.
        try:
            generation = json.loads((package / "generation.json").read_text(encoding="utf-8")) \
                if (package / "generation.json").is_file() else {}
        except json.JSONDecodeError:
            raise SystemExit(f"{package.name}: generation.json is not valid JSON")
        if "seed" in generation or "generation_settings" in generation:
            raise SystemExit(f"{package.name}: generation.json leaks the seed/generation settings")
        readme = (package / "README.md").read_text(encoding="utf-8") \
            if (package / "README.md").is_file() else ""
        if "harbor run -p \"/" in readme or ("harbor run -p \"" in readme and ":\\" in readme):
            raise SystemExit(f"{package.name}: README embeds an absolute local path")
        print(f"PASS {package.name}: Harbor schema {config.schema_version}, agent workspace only exposes chart.png")


if __name__ == "__main__":
    main()
