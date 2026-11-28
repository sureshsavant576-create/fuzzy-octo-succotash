# Vizu technical overview

## Product and data flow

Vizu is a local-first workbench for reproducible chart images, visible-evidence questions, private answer keys, and deterministic multimodal evaluation. The first release supports operations data (demand, inventory, service) and repository-derived Click charts.

- Python 3.11+, FastAPI, Pydantic, and Matplotlib generate images from structured input and saved seeds.
- `vendor/click` is a read-only Git submodule pinned at `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1`. The generator verifies that hash, counts non-empty non-comment Python lines by module, and stores selected paths and hashes with private verifier data.
- Model-safe task JSON and chart PNG are separate from `reference.json`, which contains source values, target answer, and evidence mapping.
- React, TypeScript, and Vite provide task generation, library/detail, evaluation, results, settings, and Harbor export screens.
- A server-side approved-model registry and environment-variable credentials gate live calls. Personal spend and live evaluation are disabled by default.
- Mock preview is explicitly labeled and contains no generated model response or score.
- Harbor export separates the chart/instruction from verifier/reference and Oracle solution data.

## Verification

Harbor 0.25.0 parsed all four sample task manifests. The standalone verifier covers exact structured-answer scoring. Full Harbor CLI/Docker Oracle execution remains unverified on this host; see `submission/handoff/VALIDATION.md`.

## Security and limits

Task and run records stay under ignored `backend/data/`. Secrets are read only by the backend from local environment or ignored `.env.local`; they are not returned to the frontend or placed in task packages. There is no authentication or per-user isolation, so the app is for localhost only.

Charts show value labels, so this benchmark tests chart reading and comparisons rather than OCR robustness. Strict JSON scoring checks answer correctness, not reasoning quality. No genuine model evaluation, cost, or ranking exists. Organizer clarification is still needed on whether the named repository requirement and Harbor visual runtime apply to Track 2.
