# Public repository readiness checklist

- [ ] Review the public repository contents and license notices.
- [ ] Confirm only required source, docs, four generated samples, Harbor packages, and the Click submodule pointer are present; exclude supplied PDFs, slides, screenshots, local caches, `backend/data`, and frontend build output.
- [ ] Confirm `.env.local`, provider keys, logs, and private runtime data are absent; retain only placeholders in `.env.example`.
- [ ] Run backend tests, frontend build, Harbor 0.25.0 parser validation, and a source-secret scan.
- [ ] Confirm the pinned Click submodule commit is `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1`.
- [ ] Confirm the public repository URL resolves to the intended branch and commit.
- [ ] Add the final repository URL and recorded demo-video link to the submission form.

The repository is being prepared at https://github.com/sureshsavant576-create/fuzzy-octo-succotash. Harbor Oracle execution remains blocked locally; see `VALIDATION.md`.
