# Validation

This file records what was actually checked, where, and what was not. Dates
matter: older results describe the code/host at that time, not a standing
guarantee.

## How to run the checks

Linux/macOS (Windows: use `python scripts\...` paths and
`.venv\Scripts\Activate.ps1`):

```bash
git submodule update --init --recursive   # Click tests need vendor/click
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python -m unittest discover -s tests -v
cd ../frontend
npm ci
npm run build
```

CI (`.github/workflows/ci.yml`) runs the backend tests (Python 3.11 and
3.12, with submodules), the frontend build (Node 20), and a
standard-library-only sample-integrity job. A green CI run is the current
evidence for those three; this document does not pre-claim CI results.

`backend/scripts/validate_harbor_samples.py` is a separate, manual check. It
imports Harbor's `TaskConfig`, so Harbor 0.25.0 must be installed in its own
environment (it is not in `backend/requirements.txt`). It verifies only:
required files exist, each `task.toml` parses under Harbor's schema, the
agent workspace directory contains exactly `chart.png`, and the instruction
text does not contain `reference.json` or `source_data`. It does **not**
verify reference answers, image hashes, question/answer consistency, or
verifier rewards.

## Historical results (development Windows host, before 2026-12-25)

Recorded during initial development; not re-run for this note:

- Backend/API: 13 tests passed (4 in `tests/test_api.py`, 9 in
  `tests/test_factory.py`), covering seeded generation repeatability,
  Click baseline use, public/private record split, scoring, validation
  failures, API workflows including mock preview, and Harbor verifier
  rewards for correct/wrong/malformed/missing answers.
- Frontend: TypeScript check and Vite production build passed.
- Harbor: Harbor 0.25.0 parsed all four sample `task.toml` files
  (schema 1.4). Full execution was blocked: Windows Application Control
  prevented the Harbor CLI from launching and Docker's Linux engine was
  unavailable. Container build, Oracle execution, and reward-file
  integration in a real Harbor run remain **unverified**.
- Click baseline: release 8.5.1, commit
  `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1`.
- Live model evaluation: not run; no provider was configured and no model
  results are claimed.

## Sample-integrity audit (2026-12-25, Linux)

Checked directly against the committed files in `submission/sample_tasks/`
(stdlib Python; verifier scripts run on copies under `/tmp`, so the repo
copies were not executed in place):

- All four samples (`demand-bar-maximum`, `inventory-bar-difference`,
  `service-line-trend`, `click-module-size`): `manifest.json`, `source/`,
  and `harbor/` agree on task ID, seed, generation settings, question, and
  reference answer; the `source/chart.png` and
  `harbor/environment/workspace/chart.png` SHA-256 hashes both match
  `image_sha256` in the manifest.
- Each reference target was recomputed independently from the recorded
  `source_data` (unique maximum / max−min difference / endpoint trend) and
  matches `source/reference.json` and `harbor/tests/reference.json`.
- Agent-visible files (`instruction.md`, `task.toml`,
  `environment/Dockerfile`, and the workspace containing only `chart.png`)
  contain neither the reference answer nor the target JSON. Answers **are**
  present elsewhere in the public sample bundle (`manifest.json`,
  `source/reference.json`, `harbor/tests/reference.json`,
  `harbor/solution/solve.sh`), and `harbor/generation.json` records the seed
  and settings — the bundle is for review, not held-out evaluation.
- Verifier behaviour for all four packages (`tests/verify.py`, identical
  file in each): correct answer → reward `1.0`; tampered answer (wrong
  category/direction and value+1), missing `answer.json`, malformed JSON,
  and correct answer plus an extra key → reward `0.0`. Category/direction
  matching is case- and surrounding-whitespace-insensitive; numeric fields
  must be exact integers. The verifier always exits 0 — the reward file is
  the signal — and fails closed (`0.0`) if its reference data is unreadable.

## Secret scan (2026-12-25)

Regex scan (AWS/GitHub/OpenAI/Anthropic/Google/Slack token shapes, private
keys, JWTs, bearer literals, assigned secret/password/token literals, and
secret-looking env assignments) over the working tree and every text blob in
git history (10 commits): no hits. The only env file ever tracked is
`.env.example` (placeholders). One non-secret leak was found and fixed in
the working tree: the four sample Harbor READMEs contained an absolute
Windows path from the development machine; it remains in git history.

## Still unverified

- A full Harbor 0.25.x run with Docker (Oracle reward `1.0`, known-wrong
  reward `0.0`, agent image access) on a supported host.
- Any live model evaluation; no provider has been configured.
- Byte-identical sample regeneration on a different Python/Matplotlib/
  platform combination than the recorded Python 3.12.14 / Matplotlib 3.11.2.
