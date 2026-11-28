"""Validate bundled sample package manifests with Harbor's own 0.25 schema."""

from __future__ import annotations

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
        visible_names = {path.name for path in visible.iterdir()}
        if visible_names != {"chart.png"}:
            raise SystemExit(f"{package.name}: unexpected agent-visible files: {sorted(visible_names)}")
        instruction = (package / "instruction.md").read_text(encoding="utf-8")
        if "reference.json" in instruction or "source_data" in instruction:
            raise SystemExit(f"{package.name}: private answer data is referenced by the instruction")
        print(f"PASS {package.name}: Harbor schema {config.schema_version}, agent workspace only exposes chart.png")


if __name__ == "__main__":
    main()
