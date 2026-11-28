# Demo walkthrough and recording checklist

## Suggested 4-minute walkthrough

1. Start the backend and frontend using the README; point out local-only status and that live models are not configured.
2. Create a Click visual task using a fixed seed (for example, seed 918), then show its generated bar chart, question, stable ID, and validation badge.
3. Explain that the chart is generated from the pinned Click module metrics while the evaluated model sees only the image and question. Reveal the reference only in the task review panel.
4. Show a Harbor package tree: `environment/workspace/chart.png` is model-visible; `tests/reference.json` and the Oracle solution are private.
5. Open Evaluation Runs and explain that mock preview is not a real result. The project has no genuine model findings until an approved vision model is configured.
6. Close with the four sample tasks and Harbor 0.25.0 parser evidence. State that full Harbor execution is blocked on this Windows host.

## Recording checklist

- Use readable browser zoom and hide personal notifications.
- Do not show `.env.local`, terminal environment values, or secret data.
- Keep mock labels visible and do not describe them as model outputs.
- Do not claim Harbor runtime success until CLI, Docker, and the Oracle reward are verified.
- Upload the video and verify sharing permissions before pasting its URL into the form. No video has been recorded or uploaded yet.
