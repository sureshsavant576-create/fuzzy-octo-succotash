# Harbor 0.25.x export contract

## Version alignment and verification status

The exporter targets Harbor CLI 0.25.x and writes
`schema_version = "1.4"` with `[task]`, `[metadata]`, `[agent]`,
`[verifier]`, and `[environment]` sections. On the development Windows host,
Harbor 0.25.0's `TaskConfig` parser loaded all four generated sample
manifests. That is the extent of Harbor verification so far: Windows
Application Control blocked the Harbor CLI from launching and Docker's Linux
engine was unavailable, so **no full Harbor run (container build, Oracle,
agent, reward file) has been verified**. Treat the layout below as the
intended contract, not a proven one, until the validation plan at the end
has been run on a supported host.

## Exported visual task layout

```text
<task-id>/
  task.toml
  instruction.md
  README.md
  generation.json
  environment/
    Dockerfile
    workspace/
      chart.png
  tests/
    test.sh
    verify.py
    reference.json
  solution/
    solve.sh
```

The chart is copied into the task environment image
(`environment/Dockerfile`, based on the floating `python:3.11-slim` tag).
The model-facing instruction asks the agent to write one structured JSON
answer to `/workspace/answer.json`; it contains the question and answer
schema, not the answer key or source data, and `environment/workspace/`
contains only `chart.png`.

Answer-bearing files in the package: `tests/reference.json` (target,
reference answer, source data) and `solution/solve.sh` (the Oracle answer).
`generation.json` at the package root records the seed and generation
settings, from which the task can be regenerated. The design relies on
Harbor keeping `tests/` and `solution/` out of the agent workspace and only
exposing them to the verifier/Oracle respectively; that separation is
Harbor's behaviour and has not been exercised end-to-end here. Never hand
the whole package folder (or the public sample bundle, whose manifest also
lists answers) to an evaluated agent directly.

## Verifier behaviour

`tests/verify.py` uses only Python's standard library. It compares the
structured answer against `tests/reference.json`: exact key set, exact
integer values, category/direction matched case-insensitively with
surrounding whitespace ignored. It writes `1.0` or `0.0` to
`/logs/verifier/reward.txt`. Missing, malformed, extra-key, and known-wrong
answers receive `0.0`; unreadable verifier data also fails closed at `0.0`.
The script always exits 0 — the reward file is the signal. Paths can be
overridden with `VISTALAB_WORKSPACE_DIR`, `VISTALAB_TESTS_DIR`, and
`VISTALAB_REWARD_PATH` environment variables (used by the backend tests);
whoever controls the verifier's environment controls those paths.
`solution/solve.sh` writes the reference structure, so the Oracle path
should receive `1.0` once a full run is possible. This behaviour was
exercised directly against the four bundled samples on 2026-12-25; see
[`validation.md`](validation.md).

The default environment uses `network_mode = "no-network"`. If an approved
vision agent needs egress from inside the task environment, configure an
explicit approved provider host allowlist at run time. Do not embed a key in
the task package or open network access broadly by default.

Note: `tests/test.sh` and `solution/solve.sh` must be executable for
runners that exec them directly. The bundled samples carry the executable
bit; a fresh export created on Windows may lose it when committed.

## Validation plan (not yet run end-to-end)

1. Install Harbor 0.25.0 in an isolated environment and start Docker.
2. From the project root, run
   `harbor run -p submission/sample_tasks/harbor/click-module-size -a oracle`;
   expected reward is `1.0`.
3. Run a known-wrong structured answer through the verifier; expected
   reward is `0.0`.
4. Confirm the task environment contains the chart and no `reference.json`,
   answer key, seed/settings file, or source data.
5. Run an approved vision-capable agent and confirm it can access
   `chart.png` via the selected Harbor agent/provider interface.
6. Inspect verifier logs and reward file; preserve per-task outcomes.

Whether Harbor is a required submission format for this visual track, and
whether Harbor's vision agents can read local image files using this
instruction pattern, still needs organizer confirmation.
