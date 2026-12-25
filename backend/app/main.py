from pathlib import Path
import os
from typing import Any

from dotenv import load_dotenv
from fastapi import BackgroundTasks, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from .click_source import ClickSourceError, click_baseline_commit
from .evaluation import EvaluationError, create_run, execute_run, get_run, list_models, list_runs, public_run_detail
from .factory import DOMAINS, HARBOR_DIR, TaskValidationError, export_harbor_task, generate_task, get_task, list_tasks, public_task, score_answer
from .schemas import EvaluateRequest, EvaluationRunRequest, GenerateRequest


BACKEND_DIR = Path(__file__).resolve().parents[1]
WORKSPACE_DIR = BACKEND_DIR.parent
load_dotenv(WORKSPACE_DIR / ".env.local", override=False)
load_dotenv(BACKEND_DIR / ".env.local", override=False)


app = FastAPI(title="Vizu Visual Task Factory API", version="0.1.0")
cors_origins = [origin.strip() for origin in os.getenv(
    "VISTALAB_CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:4173,http://127.0.0.1:4173",
).split(",") if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@app.middleware("http")
async def limit_request_body(request: Request, call_next):
    # Every legitimate payload here is a small JSON object; reject oversized
    # bodies before parsing instead of buffering unbounded input.
    content_length = request.headers.get("content-length")
    if content_length is not None:
        try:
            too_large = int(content_length) > 65_536
        except ValueError:
            too_large = True
        if too_large:
            return JSONResponse(status_code=413, content={"detail": "Request body too large."})
    return await call_next(request)


@app.get("/api/health")
def health() -> dict[str, str]:
    try:
        live = list_models()["live_evaluation_available"]
    except EvaluationError:
        return {"status": "ok", "model_calls": "misconfigured"}
    return {"status": "ok", "model_calls": "enabled_for_approved_models" if live else "disabled_until_approved"}


def _baseline_commit_or_none() -> str | None:
    try:
        return click_baseline_commit()
    except ClickSourceError:
        return None


@app.get("/api/metadata")
def metadata() -> dict[str, Any]:
    try:
        models = list_models()
    except EvaluationError as error:
        raise HTTPException(status_code=error.status_code, detail=str(error)) from error
    return {
        "domains": [{"id": key, "title": value["title"], "metric": value["metric"]} for key, value in DOMAINS.items()],
        "model_providers": models["models"],
        "live_evaluation_available": models["live_evaluation_available"],
        "personal_spend_enabled": models["personal_spend_enabled"],
        "source_repository": "pallets/click",
        # Read from docs/click-baseline.txt, never a second hardcoded copy
        # that can drift from the commit actually verified at generation.
        "source_commit": _baseline_commit_or_none(),
        "harbor_target": "0.25.x export",
    }


@app.get("/api/models")
def models() -> dict[str, Any]:
    try:
        return list_models()
    except EvaluationError as error:
        raise HTTPException(status_code=error.status_code, detail=str(error)) from error


@app.get("/api/tasks")
def tasks() -> list[dict[str, Any]]:
    return [public_task(task) for task in list_tasks()]


@app.post("/api/tasks/generate")
def create_task(request: GenerateRequest) -> dict[str, Any]:
    try:
        return public_task(generate_task(request))
    except ClickSourceError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@app.get("/api/tasks/{task_id}/image")
def task_image(task_id: str) -> FileResponse:
    task = get_task(task_id)
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found")
    image_path = Path(task["_image_file"])
    if not image_path.exists():
        raise HTTPException(status_code=404, detail="Task image not found")
    return FileResponse(image_path, media_type="image/png", filename=f"{task_id}.png")


@app.get("/api/tasks/{task_id}/reference")
def task_reference(task_id: str) -> dict[str, Any]:
    # The answer key is not part of the public task API. This localhost-only
    # review aid stays off unless the operator explicitly enables it with
    # VISTALAB_ALLOW_REFERENCE_ACCESS=true in the server environment.
    if os.getenv("VISTALAB_ALLOW_REFERENCE_ACCESS", "false").casefold() != "true":
        raise HTTPException(
            status_code=403,
            detail="Reference answers are disabled. Set VISTALAB_ALLOW_REFERENCE_ACCESS=true on the server to enable local review.",
        )
    task = get_task(task_id)
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found")
    return {"reference_answer": task["reference_answer"], "source_data": task["source_data"], "target": task["target"]}


@app.post("/api/tasks/{task_id}/evaluate")
def evaluate_task(task_id: str, request: EvaluateRequest) -> dict[str, Any]:
    task = get_task(task_id)
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found")
    return score_answer(task, request.answer)


@app.get("/api/runs")
def runs() -> list[dict[str, Any]]:
    return list_runs()


@app.post("/api/runs")
def start_run(request: EvaluationRunRequest, background_tasks: BackgroundTasks) -> dict[str, Any]:
    try:
        run = create_run(request.model_dump())
    except EvaluationError as error:
        raise HTTPException(status_code=error.status_code, detail=str(error)) from error
    selected_models = run.pop("_selected_models", None)
    selected_tasks = run.pop("_tasks", None)
    if selected_models is not None and selected_tasks is not None:
        background_tasks.add_task(execute_run, run["id"], selected_models, selected_tasks)
    return public_run_detail(run)


@app.get("/api/runs/{run_id}")
def run_detail(run_id: str) -> dict[str, Any]:
    run = get_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Evaluation run not found")
    return public_run_detail(run)


@app.post("/api/tasks/{task_id}/export/harbor")
def export_task(task_id: str) -> dict[str, str]:
    task = get_task(task_id)
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found")
    try:
        task_dir = export_harbor_task(task)
    except TaskValidationError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except OSError as error:
        raise HTTPException(status_code=500, detail="Harbor export failed; check the server data directory.") from error
    return {"path": str(task_dir), "status": "exported_schema_aligned_not_run", "target": "Harbor 0.25.x"}


@app.get("/api/harbor/exports")
def harbor_exports() -> list[dict[str, str]]:
    HARBOR_DIR.mkdir(parents=True, exist_ok=True)
    exports: list[dict[str, str]] = []
    for task_dir in HARBOR_DIR.iterdir():
        if not task_dir.is_dir() or not (task_dir / "task.toml").is_file():
            continue
        task = get_task(task_dir.name)
        if task is None:
            continue
        exports.append({
            "task_id": task["id"],
            "task_name": f"{task['category']} · {task['chart_type']} chart · {task['id'][:8]}",
            "path": str(task_dir),
            "status": "exported_schema_aligned_not_run",
            "created_at": task["created_at"],
        })
    return sorted(exports, key=lambda row: row["created_at"], reverse=True)
