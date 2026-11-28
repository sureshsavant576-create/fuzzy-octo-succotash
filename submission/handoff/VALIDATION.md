# Validation record

Checked on 2026-11-29 (Asia/Kolkata) in the supplied Windows workspace.

## Passed

- Backend: `python -m unittest discover -s tests -v` — 13 tests passed. Includes Click source and baseline checks, seeded reproducibility, answer privacy, correct/incorrect/malformed/missing scoring, invalid-task rejection, API generation/review/mock/export, and Harbor verifier cases.
- Frontend: `npm run build` — TypeScript check and Vite production build passed.
- Harbor package parsing: Harbor 0.25.0 `TaskConfig` parsed all four exported sample `task.toml` files (schema 1.4). The validator confirmed required package files and that the agent workspace contains only `chart.png`.
- Samples: four reproducible task/image/package pairs exist. The Click image shows all eight bar labels and values legibly; its chart and private source record agree on `termui` as maximum at 823 lines. Other answers are demand `South / 230`, inventory difference `43`, and service trend `increased by 20`.
- Separation and scoring: tests confirmed that task-facing records omit source data and reference answers. The Harbor verifier awards 1.0 to the correct structured answer and 0.0 to wrong, malformed, and missing answers.
- Source pin: `vendor/click` is the clean `pallets/click` 8.5.1 checkout at `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1`.
- Secret handling: no `.env.local` is present; `.env.example` contains placeholders. Source scan and staged-file review must be repeated immediately before publication.

## Blocked or unverified

- Harbor runtime: the installed Harbor 0.25.0 executable is present, but Windows Application Control blocked it from launching. `docker version` also could not connect to `//./pipe/dockerDesktopLinuxEngine` because the Docker Desktop Linux engine is unavailable. Therefore Harbor Oracle execution, image mounting in a running task, and reward-file integration were not verified end to end.
- Vision-agent integration: no Harbor-compatible vision provider/agent was configured. Confirm the image-access contract and applicable visual-track validation with the organizer.
- Interactive frontend: production build and API/unit workflow checks passed, but no fresh browser-based keyboard, responsive, contrast, or interaction review was completed in this validation pass.
- Live model findings: none. Live calls remain disabled pending organizer-provided model access and an approved usage cap. Mock preview is not evaluation data.

## Reproduction

```powershell
cd backend
python -m unittest discover -s tests -v
python scripts\validate_harbor_samples.py
cd ..\frontend
npm ci
npm run build
```

The Harbor parser command requires Harbor 0.25.0 installed in the selected Python environment. See `submission/handoff/HARBOR_SETUP.md` for the full-run requirement and host limitation.
