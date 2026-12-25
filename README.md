# Vizu

Local-first generator for seeded visual chart questions. It builds labelled
bar/line charts from synthetic operations data (demand, inventory, service) or
from module metrics of a pinned `pallets/click` checkout, computes the answer
from the underlying data, scores structured JSON answers deterministically,
and can export Harbor 0.25.x–targeted task packages.

## Status and limits (read first)

- **Localhost only.** There is no authentication or per-user isolation. Anyone
  who can reach the API can list/generate/export tasks. The reference-answer
  endpoint `GET /api/tasks/<task-id>/reference` is disabled by default (403)
  and only enabled with server env `VISTALAB_ALLOW_REFERENCE_ACCESS=true` for
  local review. Do not port-forward, tunnel, or deploy this as-is.
- **No live model results.** The model registry is empty by default
  (`VISTALAB_MODELS_JSON=[]`), so no provider calls happen until a model is
  configured server-side (see below). A clearly labelled mock preview
  (API + UI button) returns a `mock_preview` record with no model response
  and no score; it is never presented as a live evaluation.
- **Harbor export is schema-targeted, not run-verified.** Packages use
  `schema_version = "1.4"` for Harbor CLI 0.25.x. Harbor 0.25.0's parser
  loaded the four sample manifests on the development host, but a full
  Harbor/Docker run (container build, Oracle, reward file) has **not** been
  verified. See [`docs/harbor-compatibility.md`](docs/harbor-compatibility.md).
- **Sample answers are public.** The four examples in
  [`submission/sample_tasks`](submission/sample_tasks) include their answers
  (manifest, `source/reference.json`, Harbor `tests/` and `solution/`) for
  human review. They are examples, not held-out evaluation tasks and not
  model results. Never give the whole sample folder to an evaluated model;
  only the chart and question are model-facing.
- Charts have **visible value labels** at every difficulty, so questions test
  reading labelled charts, not estimating unlabelled values.

## Reproducibility, precisely

Same seed + same generation settings + same pinned Click commit reproduce the
same data, question, and answer. Two caveats:

- The task ID is a hash that includes the Python and Matplotlib versions, so
  the same seed produces a **different task ID** under different
  Python/Matplotlib versions.
- PNG bytes (and therefore `image_sha256`) can change across
  Matplotlib/font/platform versions. Byte-identical images are only expected
  in the same rendering environment. The bundled samples were generated with
  Python 3.12.14 and Matplotlib 3.11.2.

Click metrics are non-empty, non-comment source lines per module under
`src/click/**/*.py` (excluding `__init__.py`; docstrings count as lines). The
backend verifies the submodule `HEAD` equals the pinned commit
`cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` before generating, but it does not
check for a dirty working tree — local edits to `vendor/click` would change
metrics without changing `HEAD`. See
[`docs/click-baseline.txt`](docs/click-baseline.txt).

## Run locally

Requirements: Python 3.11+, Node.js 20+, Git.

Clone with the Click submodule (or run the update command in an existing
clone), then verify the pinned commit:

```bash
git clone --recurse-submodules <this-repo-url>
# existing clone instead:
git submodule update --init --recursive
git -C vendor/click rev-parse HEAD
# expected: cf19179e8e2fd54c601378cec9e0d21bb12b6fb1
```

Backend — Linux/macOS:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload
```

Backend — Windows (PowerShell):

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload
```

Frontend (separate terminal, all platforms):

```bash
cd frontend
npm ci
npm run dev
```

Open <http://127.0.0.1:5173/> for the landing page and
<http://127.0.0.1:5173/app> for the task workspace. In dev mode the UI calls
the API at `http://127.0.0.1:8001`. A production build (`npm run build`) does
not serve itself and the backend does not serve `frontend/dist/`; if you host
the build elsewhere, set `VITE_API_BASE_URL` at build time (it is public,
build-time config — never put a secret in a `VITE_*` variable) and allow that
origin in `VISTALAB_CORS_ORIGINS`.

## Generate and export

Use **Generate task** in the UI, or call the API:

```bash
curl -X POST http://127.0.0.1:8001/api/tasks/generate \
  -H 'Content-Type: application/json' \
  -d '{"chart_type":"bar","domain":"click","question_type":"highest","difficulty":"medium","item_count":8,"seed":918}'
```

```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8001/api/tasks/generate `
  -ContentType 'application/json' `
  -Body '{"chart_type":"bar","domain":"click","question_type":"highest","difficulty":"medium","item_count":8,"seed":918}'
```

The generate/list responses omit `reference_answer`, `target`, and
`source_data`; those live in `backend/data/tasks/<task-id>/reference.json`
(git-ignored); the `/reference` endpoint returns them only when
`VISTALAB_ALLOW_REFERENCE_ACCESS=true` is set server-side (403 by default),
and score responses never contain the reference answer. Export a task from its detail view or with
`POST /api/tasks/<task-id>/export/harbor`; packages land in
`backend/data/harbor/<task-id>/` (git-ignored). In an exported package the
agent workspace (`environment/workspace/`) contains only `chart.png`; the
answer is in `tests/reference.json` and `solution/solve.sh`;
`generation.json` at the package root records chart/question metadata without
the seed or generation settings. The whole package folder must still not be
handed to an evaluated agent outside Harbor's own
separation of `environment/`, `tests/`, and `solution/`.

Rebuild the bundled samples (requires the pinned Click submodule; this
overwrites `submission/sample_tasks/`):

```bash
cd backend
python scripts/generate_handoff_samples.py   # Windows: python scripts\generate_handoff_samples.py
```

## Checks

```bash
cd backend
python -m unittest discover -s tests -v
cd ../frontend
npm ci
npm run build
```

The Click tests require the initialized `vendor/click` submodule. CI
(`.github/workflows/ci.yml`) runs the backend tests, the frontend build, and
a standard-library sample-integrity check (manifest/image hashes and
correct-vs-tampered verifier rewards).

`backend/scripts/validate_harbor_samples.py` additionally parses the sample
`task.toml` files with Harbor's own schema. Harbor is **not** in
`backend/requirements.txt`; install it in a separate environment:

```bash
python -m venv .venv-harbor
# activate it, then:
pip install "harbor==0.25.0"
python backend/scripts/validate_harbor_samples.py
```

That script checks required files, the Harbor schema, that the agent
workspace contains only `chart.png`, and that the instruction does not
mention `reference.json`/`source_data`. It does not verify answers, image
hashes, or verifier behaviour. See [`docs/validation.md`](docs/validation.md)
for what has actually been checked and when.

## Models and credentials

Live evaluation is off by default. To enable it, copy `.env.example` to
`.env.local` in the project root (or `backend/.env.local`) and configure an
approved model there. Notes:

- Only `.env.local` files are loaded (root first, then `backend/`; real
  environment variables take precedence over both). A plain `.env` file is
  **not** loaded.
- `.env.local` is git-ignored. Never put credential values in
  `.env.example`, frontend code or `VITE_*` variables, browser storage, logs,
  task packages, or commits. `.env.example` documents the
  `VISTALAB_MODELS_JSON` format; entries reference secret values by
  environment-variable **name** (`api_key_env`, `endpoint_env`).
- Endpoints must be HTTPS (or loopback HTTP). Personal-account spend stays
  blocked unless `VISTALAB_ALLOW_PERSONAL_SPEND=true` is set explicitly, and
  each live run still requires in-UI usage confirmation plus call/cost caps.
- No provider is configured in this repository and no model results are
  claimed.

## License

No license has been granted for this repository yet (there is no `LICENSE`
file), so default copyright applies. The `vendor/click` submodule is the
upstream `pallets/click` project under its own license; see that checkout.
