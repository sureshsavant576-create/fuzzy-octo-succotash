# Vizu

Local-first generator for reproducible visual questions. It turns pinned `pallets/click` module metrics and synthetic operations data into labeled charts, computes answers independently, and exports Harbor 0.25.x task packages. It stays on the visual-task track.

## Run locally

Requirements: Python 3.11+, Node.js 20+, Git. From the project root:

```powershell
git submodule update --init --recursive
git -C vendor/click rev-parse HEAD
```

The expected Click commit is `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1`. Then start the backend and frontend in separate terminals:

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8001
```

```powershell
cd frontend
npm ci
npm run dev
```

Open the Vite URL shown in the terminal. The UI defaults to Click charts; demand, inventory, and service charts remain available.
The editorial homepage is at /; open the task workspace at /app. Workspace sections and task/run details have separate direct URLs.

## Generate and export

Use **Generate task** in the UI, or call the API:

```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8001/api/tasks/generate `
  -ContentType 'application/json' `
  -Body '{"chart_type":"bar","domain":"click","question_type":"highest","difficulty":"medium","item_count":8,"seed":918}'
```

Export a reviewed task from its detail view or with `POST /api/tasks/<task-id>/export/harbor`. Generated images and answers are deterministic from the seed. Public task inputs contain only the question and chart; answer keys stay in private verifier data.

Four seeded image and Harbor-package examples are in [`submission/sample_tasks`](submission/sample_tasks). They are examples, not model results. Rebuild them from the pinned Click checkout with:

```powershell
cd backend
python scripts\generate_handoff_samples.py
```

## Checks

```powershell
cd backend
python -m unittest discover -s tests -v
python scripts\validate_harbor_samples.py
cd ..\frontend
npm run build
```

The Harbor 0.25.0 parser validation passes. For an Oracle run, install Harbor 0.25.0, start Docker, then run `harbor run -p submission/sample_tasks/harbor/click-module-size -a oracle` from the project root. Full execution was blocked on the development host by Windows Application Control and an unavailable Docker Linux engine. See [`docs/harbor-compatibility.md`](docs/harbor-compatibility.md) and [`docs/validation.md`](docs/validation.md).

## Models and credentials

Live model calls are disabled until an approved provider/model and usage cap are configured. The mock preview is clearly labeled and does not create scores or model responses. Configure credentials only in a server-side environment variable or ignored `.env.local`; never paste secrets into chat or put them in frontend code, browser storage, logs, task packages, or commits. `.env.example` has placeholders only. No personal spend is enabled.

This app is intended for localhost: it has no authentication or per-user isolation. The participant guide scopes the named repositories to coding tasks, while the submission resource appears general; this project follows the Click instruction while remaining visual. Confirm track-specific repository and Harbor requirements with the organizer.
