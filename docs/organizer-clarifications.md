# Organizer clarifications

The project remains Track 2, Visual Task Factory. Per the user's instruction, the required `pallets/click` checkout is a pinned source of chart data; the evaluated tasks still ask visual questions about chart evidence.

## Repository requirement

The participant guide scopes `pallets/click`, `colinhacks/zod`, and `open-source-parsers/jsoncpp` to Track 1, Coding Task Factory. The submission-page resource says one named repository is compulsory without clearly limiting that statement to Track 1. This implementation follows the user's direct instruction to use Click; organizer confirmation may still be needed for judging scope.

Ask the organizer:

> For Track 2 Visual Task Factory, must we choose one of the three named coding repositories, or are those repository requirements scoped to Track 1? We are building synthetic chart images, visual questions, independently computed answers, and multimodal model evaluation.

Selected source: `pallets/click`, release 8.5.1, commit `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1`, as a read-only pinned submodule at `vendor/click`. The generator counts non-empty, non-comment Python lines from its modules and uses those values to create chart-based visual questions. It does not modify Click source. See [click-baseline.txt](click-baseline.txt).

## Harbor 0.25.x visual-task contract

Harbor 0.25.0's tagged task creator guide and example confirm the 1.4 schema version and standard task package layout used by the exporter. Harbor 0.25.x remains the compatibility target. The visual-track requirement and organizer's vision-agent/image interface remain unconfirmed. Schema parsing has been verified, but a full Harbor task run may remain blocked by the local CLI/Docker environment.

Ask the organizer and confirm against the 0.25.x schema:

1. Is Harbor 0.25.x required for Track 2?
2. Does the proposed standard package layout apply to visual questions, including a `tests/test.sh` deterministic verifier and hidden reference data?
3. Can the selected vision agent inspect a local `environment/workspace/chart.png` image, and what provider/agent interface should be used?
4. Is `/workspace/answer.json` an acceptable response path for the verifier?
5. Are exact structured-answer comparisons the desired visual score, and how should category-level scores be reported?
6. Does Harbor's Oracle validation flow count as the required solvability evidence for Track 2?

Describe generated Harbor bundles as schema-validated exports until the organizer confirms the visual-task contract and the required runtime validation has passed.

## Model access and spend

Use organizer-provided vision-capable access if available. Keep live provider calls disabled until the permitted provider, credential setup, and pilot limit are known. No personal spend is authorized by the current project decisions.
