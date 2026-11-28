"""Read reproducible visual-task data from the pinned pallets/click checkout."""

from __future__ import annotations

import hashlib
import os
import random
import subprocess
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[2]
CLICK_REPO = PROJECT_ROOT / "vendor" / "click"
BASELINE_FILE = PROJECT_ROOT / "docs" / "click-baseline.txt"


class ClickSourceError(RuntimeError):
    """Raised when the required Click source baseline is missing or drifted."""


def _baseline() -> dict[str, str]:
    if not BASELINE_FILE.is_file():
        raise ClickSourceError("Click baseline record is missing; initialize the vendor/click submodule.")
    values = {}
    for line in BASELINE_FILE.read_text(encoding="utf-8").splitlines():
        if line and not line.lstrip().startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip()
    if not values.get("commit") or not values.get("release_tag"):
        raise ClickSourceError("Click baseline record must include a release tag and exact commit.")
    return values


def click_module_metrics() -> tuple[list[dict[str, object]], str]:
    baseline = _baseline()
    source_root = CLICK_REPO / "src" / "click"
    if not source_root.is_dir():
        raise ClickSourceError("Click source is unavailable. Run `git submodule update --init --recursive`.")
    try:
        git_env = {key: value for key, value in os.environ.items() if not key.startswith("GIT_CONFIG_")}
        commit = subprocess.run(
            ["git", "-C", str(CLICK_REPO), "rev-parse", "HEAD"],
            check=True,
            capture_output=True,
            text=True,
            timeout=10,
            env=git_env,
        ).stdout.strip()
    except (OSError, subprocess.SubprocessError) as error:
        detail = getattr(error, "stderr", "")
        suffix = f" Git reported: {detail.strip()}" if detail else ""
        raise ClickSourceError("Could not verify the Click submodule commit; install Git and initialize the submodule." + suffix) from error
    if commit != baseline["commit"]:
        raise ClickSourceError(
            f"Click checkout is {commit}, but this task source requires pinned commit {baseline['commit']}."
        )

    rows: list[dict[str, object]] = []
    for path in sorted(source_root.rglob("*.py")):
        if path.name == "__init__.py":
            continue
        raw = path.read_bytes()
        text = raw.decode("utf-8")
        line_count = sum(
            1 for line in text.splitlines()
            if line.strip() and not line.lstrip().startswith("#")
        )
        if line_count <= 0:
            continue
        relative = path.relative_to(source_root).with_suffix("").as_posix()
        rows.append({
            "label": relative,
            "value": line_count,
            "source_path": path.relative_to(CLICK_REPO).as_posix(),
            "source_sha256": hashlib.sha256(raw).hexdigest(),
        })
    if len(rows) < 8:
        raise ClickSourceError(f"Expected at least 8 Click source modules, found {len(rows)}.")
    return rows, commit


def select_click_metrics(
    rows: list[dict[str, object]], count: int, difficulty: str, rng: random.Random
) -> list[dict[str, object]]:
    """Make easy tasks include the clear outlier and medium tasks compare closer modules."""
    ordered = sorted(rows, key=lambda row: (-int(row["value"]), str(row["label"])))
    if difficulty == "easy":
        return [ordered[0], *rng.sample(ordered[1:], count - 1)]
    # Skip the largest two outliers; use the next band so value gaps are usually tighter.
    candidates = ordered[2 : min(len(ordered), 2 + count + 4)]
    if len(candidates) < count:
        candidates = ordered[2:]
    return rng.sample(candidates, count)
