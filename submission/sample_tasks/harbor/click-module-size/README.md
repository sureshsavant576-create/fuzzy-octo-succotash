# Harbor visual task: vizu/click-source-visual-0ce8102d9c78eb33d8bf2a03

This task asks an agent to answer a question from a visual chart. The chart is generated from the pinned pallets/click source tree; the answer key is computed independently and is only present in the verifier and Oracle solution paths.

## Harbor version and setup

Target schema: Harbor 1.4 (Harbor CLI 0.25.x). Install with `python -m pip install "harbor==0.25.*"` and ensure Docker is running. Check the installed CLI using `harbor --version`.

## Run

```bash
harbor run -p "C:/Users/sures/Downloads/good/backend/data/harbor/0ce8102d9c78eb33d8bf2a03" -a oracle
```

Oracle reward should be `1.0`. For a vision-capable agent supported by the installation:

```bash
harbor run -p "C:/Users/sures/Downloads/good/backend/data/harbor/0ce8102d9c78eb33d8bf2a03" -a <agent_name> -m "<provider/model>"
```

No paid provider call is made by exporting or running the Oracle. Replace placeholders only after organizer access and a spend limit are configured.

## Layout

- `instruction.md`: model-facing question and required JSON response format.
- `environment/workspace/chart.png`: model-visible chart image.
- `tests/reference.json`: verifier-only answer, source data, and task type.
- `tests/verify.py` and `tests/test.sh`: deterministic verifier writing Harbor's reward file.
- `solution/solve.sh`: Oracle answer used to check solvability.

The organizer has not confirmed that Harbor is required for Track 2. This bundle follows the Harbor 0.25.x task format; confirm the visual-task agent/image contract before submission.
