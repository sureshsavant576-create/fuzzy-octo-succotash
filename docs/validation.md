# Validation

Checked on the development Windows host. Run the backend and frontend checks from the project root:

```powershell
cd backend
python -m unittest discover -s tests -v
python scripts\validate_harbor_samples.py
cd ..\frontend
npm ci
npm run build
```

## Results

- Backend/API: 13 tests passed, covering repeatable Click chart generation, baseline verification, private answers, scoring, validation failures, API workflows, and Harbor verifier behavior.
- Frontend: TypeScript check and Vite production build passed.
- Harbor: Harbor 0.25.0 parsed all four sample `task.toml` files (schema 1.4); the agent workspace exposes only `chart.png`.
- Click baseline: release 8.5.1, commit `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1`.
- Live model evaluation: not run; no provider was configured and no model results are claimed.

## Runtime limitation

Full Harbor execution was not verified on the development host. Windows Application Control blocked the Harbor CLI from launching, and Docker's Linux engine was unavailable. Container build, Oracle execution, and reward-file integration still need a run on a supported host with Harbor 0.25.x and Docker.
