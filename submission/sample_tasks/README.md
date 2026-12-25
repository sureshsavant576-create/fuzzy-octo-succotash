# Deterministic sample visual tasks

These samples were generated locally by `backend/scripts/generate_handoff_samples.py`. The manifest records the seed, settings, question, reference answer, and image hash for human review only: the seed deterministically regenerates the answer, so the manifest and the `source/` examples (which include a separate `reference.json`) must never be passed to an evaluated model. Each Harbor folder keeps only the chart under `environment/workspace/` (the agent-visible input), verifier data under `tests/`, and a seed-free `generation.json` at the package root.

The Click sample uses the read-only `pallets/click` checkout pinned at commit `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1`; its module line counts drive a visual bar-chart question. The other samples use synthetic operations data.

These are task examples, not model evaluation results. No model was called to create them.
