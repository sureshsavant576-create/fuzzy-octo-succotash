"""Read reproducible visual-task data from the pinned pallets/click checkout."""

from __future__ import annotations

import hashlib
import os
import random
import re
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
    if not re.fullmatch(r"[0-9a-f]{40}", values["commit"]):
        raise ClickSourceError("Click baseline commit must be a full 40-character commit hash.")
    return values


def click_baseline_commit() -> str:
    """Pinned commit from the baseline record (single source of truth)."""
    return _baseline()["commit"]


def click_module_metrics() -> tuple[list[dict[str, object]], str]:
    baseline = _baseline()
    source_root = CLICK_REPO / "src" / "click"
    if not source_root.is_dir():
        raise ClickSourceError("Click source is unavailable. Run `git submodule update --init --recursive`.")
    # Strip every GIT_* variable: GIT_DIR/GIT_WORK_TREE/GIT_CONFIG_* in the
    # server environment would silently redirect verification to another repo.
    git_env = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}

    def git(*args: str) -> str:
        try:
            return subprocess.run(
                ["git", "-C", str(CLICK_REPO), *args],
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

    commit = git("rev-parse", "HEAD")
    if commit != baseline["commit"]:
        raise ClickSourceError(
            f"Click checkout is {commit}, but this task source requires pinned commit {baseline['commit']}."
        )
    # HEAD alone does not prove the measured files are the pinned ones: a
    # dirty working tree would change the metrics while still claiming the
    # pinned commit. Reject modified or untracked files under src/click.
    if git("status", "--porcelain", "--", "src/click"):
        raise ClickSourceError(
            "Click checkout has modified or untracked files under src/click; "
            "restore the pinned tree (git -C vendor/click checkout -- src/click) before generating tasks."
        )

    rows: list[dict[str, object]] = []
    for path in sorted(source_root.rglob("*.py")):
        if path.name == "__init__.py":
            continue
        try:
            raw = path.read_bytes()
            text = raw.decode("utf-8")
        except (OSError, UnicodeDecodeError) as error:
            raise ClickSourceError(f"Click source file {path.name} could not be read as UTF-8.") from error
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
    if difficulty not in {"easy", "medium"}:
        raise ClickSourceError(f"Unknown difficulty {difficulty!r} for Click task selection.")
    if not 1 <= count <= len(rows):
        raise ClickSourceError(f"Cannot select {count} Click modules from {len(rows)} available.")
    ordered = sorted(rows, key=lambda row: (-int(row["value"]), str(row["label"])))
    if difficulty == "easy":
        return [ordered[0], *rng.sample(ordered[1:], count - 1)]
    # Skip the largest two outliers; use the next band so value gaps are usually tighter.
    candidates = ordered[2 : min(len(ordered), 2 + count + 4)]
    if len(candidates) < count:
        candidates = ordered[2:]
    if len(candidates) < count:
        candidates = ordered
    return rng.sample(candidates, count)
