# Visual Task Factory handoff

## Team

- Team name: Dark Lord
- Team leader: SURESH KISHOR SAVANT
- Project: Vizu — Visual Task Factory

## Brief

Teams need reproducible visual question-answering tasks whose answers can be checked independently of the multimodal models being evaluated. Vizu generates labeled chart images from structured data, asks questions grounded in visible evidence, and keeps reference answers private for deterministic scoring.

## Solution

Vizu generates synthetic demand, inventory, and service charts and visual charts from a read-only `pallets/click` checkout pinned to 8.5.1 (`cf19179e8e2fd54c601378cec9e0d21bb12b6fb1`). It records seeds and settings, validates that the image is readable and the answer is unique, and exports Harbor 0.25.x-compatible packages. Evaluated models receive only an image and question. The verifier computes exact scores separately.

## Stack

Python 3.11, FastAPI, Pydantic, Matplotlib, React, TypeScript, Vite, and Harbor 0.25.x-compatible task packaging. Local-first; Harbor uses Docker. API credentials are configured server-side through environment variables or ignored `.env.local`.

## Evidence and status

The project includes four seeded sample visual tasks, source images, Harbor packages parsed by Harbor 0.25.0, 13 passing backend tests, and a successful frontend production build. Harbor Oracle execution is unverified because Windows Application Control blocked the CLI and Docker's Linux engine was unavailable. No live model was called, so no model results are claimed. See `submission/handoff/VALIDATION.md`.

## Links to provide

- Public repository: https://github.com/sureshsavant576-create/fuzzy-octo-succotash
- Demo video: record, upload, and verify link access before pasting

## Organizer clarification

This project follows the instruction to use Click as a visual chart data source while staying on the visual track. The participant guide associates named repositories with coding tasks, while the submission resource appears general. Confirm whether the repository note and Harbor 0.25.x runtime requirements apply to this visual track, plus the accepted vision-agent image interface and Oracle/verifier checks.
