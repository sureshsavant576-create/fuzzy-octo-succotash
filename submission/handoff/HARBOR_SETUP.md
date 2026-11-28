# Harbor 0.25.x setup and package notes

Verified target: Harbor **0.25.0**, task schema version **1.4**. This is a compatibility target and export format; the organizer has not confirmed Harbor is mandatory for this visual track. The required visual task source is pinned `pallets/click` release 8.5.1 at `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1`.

Each sample package under `submission/sample_tasks/harbor/` contains:

```text
task.toml
instruction.md
environment/Dockerfile
environment/workspace/chart.png
tests/test.sh
tests/verify.py
tests/reference.json
solution/solve.sh
generation.json
README.md
```

The evaluated agent receives the task instruction and `environment/workspace/chart.png`. The reference answer and source data are kept under `tests/`; they are not included in the agent workspace. The verifier compares the agent's `answer.json` against a deterministic JSON target and writes a Harbor reward of 1.0 or 0.0. The oracle script demonstrates the expected output.

Install the pinned validator/CLI in a clean Python environment and verify the version:

```powershell
uv tool install harbor==0.25.0
harbor --version
```

Start Docker Desktop with its Linux engine, then from the repository root:

```powershell
harbor run -p submission/sample_tasks/harbor/demand-bar-maximum -a oracle
```

Expected verifier reward is `1.0`. The other sample package paths work the same way. For a model agent, Harbor needs a vision-capable agent/provider configuration that can open the image path inside the environment. Confirm that image interface against the actual Harbor 0.25.x agent and organizer requirements before claiming visual-task runtime compatibility.

Validation performed here parsed each `task.toml` with Harbor 0.25.0 `TaskConfig` and confirmed expected files and answer isolation. Full CLI execution and container validation could not be completed on this machine: Windows Application Control blocked launching the Harbor executable, and Docker Desktop's Linux engine was not running. Track-specific `nop`/`oracle` requirements from the participant guide must not be presumed to govern this visual project; obtain organizer confirmation.
