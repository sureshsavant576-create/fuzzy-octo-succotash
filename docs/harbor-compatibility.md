# Harbor 0.25.x export contract

## Version alignment

The exporter targets Harbor CLI 0.25.x and `schema_version = "1.4"`, matching the official Harbor v0.25.0 task example. It writes `[task]`, `[metadata]`, `[agent]`, `[verifier]`, and `[environment]` sections. The task structure follows the v0.25.0 create-task guide: root `task.toml` and `instruction.md`, an `environment/Dockerfile`, required `tests/test.sh`, and optional but included `solution/solve.sh` for Oracle validation.

Harbor 0.25.0 is installed in an isolated local validation environment, and its `TaskConfig` parser successfully loaded all four generated sample manifests. Windows Application Control blocked the Harbor CLI process from launching, while Docker's Linux engine is unavailable, so the exported bundles have not been validated by a full task run.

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

The chart is copied into the task environment image. The model-facing instruction asks the agent to write one structured JSON answer to `/workspace/answer.json`. It does not contain the answer key or source data. Harbor makes `tests/` available during verification, not as part of the task workspace given to the agent. The reference target is also embedded in the Oracle solution, which is kept under `solution/` for Harbor's Oracle agent.

The verifier uses only Python's standard library, compares the exact structured fields against the hidden target, and writes `1.0` or `0.0` to `/logs/verifier/reward.txt`. Invalid/missing JSON and known-wrong answers receive `0.0`. `solution/solve.sh` writes the reference structure so the Oracle path should receive `1.0`.

## Validation plan

1. Install Harbor 0.25.x and Docker using the project README instructions.
2. Run `harbor run -p "<task-dir>" -a oracle`; expected reward is `1.0`.
3. Run a known-wrong structured answer through `tests/test.sh`; expected reward is `0.0`.
4. Confirm task environment contains the chart and no `reference.json`, answer key, or source data.
5. Run an approved vision-capable agent and confirm it can access `chart.png` via the selected Harbor agent/provider interface.
6. Inspect verifier logs and reward file; preserve per-task outcomes.

The default environment uses `network_mode = "no-network"`. If an approved vision agent needs egress from inside the task environment, configure an explicit approved provider host allowlist at run time. Do not embed a key in the task package or open network access broadly by default.

## Track 2 requirement status

Harbor is an export/validation target, not a confirmed requirement for this visual track. The implementation follows the user's explicit instruction to use the read-only `pallets/click` source while preserving visual questions. The participant guide scopes named repositories to coding tasks while the submission resource appears general; organizer confirmation is still needed for track scope, Harbor submission requirements, and whether Harbor's vision agents can read local image files using this instruction pattern.
