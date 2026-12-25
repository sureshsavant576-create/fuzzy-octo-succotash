import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, AlertTriangle, ArrowDownToLine, ArrowRight, BarChart3, Boxes,
  Check, CircleHelp, Clock3, Database, Eye, FileDown,
  FlaskConical, Image as ImageIcon, Layers3, LockKeyhole, Menu, Plus, RefreshCw,
  Search, Settings2, ShieldCheck, Sparkles, Target, X,
} from "lucide-react";
import LandingPage from "./LandingPage";
import "./workspace.css";

const API = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? "http://127.0.0.1:8001" : "");

type Section = "overview" | "create" | "library" | "detail" | "evaluations" | "runs" | "results" | "harbor" | "settings";
type Validation = { valid: boolean; image_width: number; image_height: number; visible_values: boolean; unique_answer: boolean };
type Task = {
  id: string; created_at: string; family: string; category: string; chart_type: "bar" | "line";
  difficulty: "easy" | "medium"; question_type: "highest" | "difference" | "trend"; seed: number;
  question: string; answer_schema: Record<string, unknown>; generation_settings: Record<string, unknown>;
  image_file: string; image_sha256: string; validation: Validation;
};
type Model = {
  id: string; label: string; provider: string; model: string; billing_source: string;
  max_cost_per_call_usd: number; max_output_tokens: number;
  ready: boolean; disabled_reason: string | null;
};
type Usage = { input_tokens: number | null; output_tokens: number | null; cost_usd: number | null; cost_basis?: string | null };
type RunSummary = {
  id: string; mode: "live" | "mock_preview"; status: string; created_at: string; finished_at?: string;
  model_ids: string[]; task_ids: string[]; result_count: number; scored_count: number;
  error_count: number; accuracy: number | null; usage: Usage; message?: string | null;
};
type RunResult = {
  task_id: string; model_id: string; model: string; provider: string; response: string | null;
  score: { correct: boolean; score: number; response_status?: "correct" | "incorrect" | "malformed" | "missing" } | null;
  error: string | null; latency_ms: number | null; usage: Usage | null;
};
type RunDetail = RunSummary & { results: RunResult[]; prompt_version?: string; max_cost_usd?: number; projected_max_cost_usd?: number };
type HarborExport = { task_id: string; task_name: string; status: string; created_at: string };
type Notice = { tone: "success" | "error" | "info"; text: string };

const domainNames: Record<string, string> = { demand: "Demand", inventory: "Inventory", service: "Service", click: "Click repository" };
const questionNames: Record<string, string> = { highest: "Find the maximum", difference: "Compare values", trend: "Read the trend" };
const sections: { id: Section; label: string; icon: typeof BarChart3 }[] = [
  { id: "overview", label: "Overview", icon: BarChart3 },
  { id: "create", label: "Create tasks", icon: Plus },
  { id: "library", label: "Task library", icon: ImageIcon },
  { id: "evaluations", label: "Evaluation runs", icon: FlaskConical },
  { id: "runs", label: "Run history", icon: Activity },
  { id: "harbor", label: "Harbor export", icon: Boxes },
  { id: "settings", label: "Settings", icon: Settings2 },
];

function readRoute(): { isHome: boolean; section: Section; taskId: string | null; runId: string | null; unknown: boolean } {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  if (path === "/" || path === "/home") return { isHome: true, section: "overview", taskId: null, runId: null, unknown: false };
  const parts = path.split("/").filter(Boolean).map((part) => { try { return decodeURIComponent(part); } catch { return part; } });
  const route = parts[1] ?? "";
  if (parts[0] === "app" && route === "tasks" && parts[2] && parts.length === 3) return { isHome: false, section: "detail", taskId: parts[2], runId: null, unknown: false };
  if (parts[0] === "app" && route === "results" && parts[2] && parts.length === 3) return { isHome: false, section: "results", taskId: null, runId: parts[2], unknown: false };
  const sectionByRoute: Record<string, Section> = { "": "overview", create: "create", tasks: "library", evaluations: "evaluations", runs: "runs", results: "results", harbor: "harbor", settings: "settings" };
  const known = parts[0] === "app" && route in sectionByRoute && parts.length <= 2;
  return { isHome: false, section: sectionByRoute[route] ?? "overview", taskId: null, runId: null, unknown: !known };
}

function routeForSection(section: Section, resourceId?: string | null): string {
  if (section === "overview") return "/app";
  if (section === "create") return "/app/create";
  if (section === "library") return "/app/tasks";
  if (section === "detail") return resourceId ? `/app/tasks/${encodeURIComponent(resourceId)}` : "/app/tasks";
  if (section === "results") return resourceId ? `/app/results/${encodeURIComponent(resourceId)}` : "/app/results";
  return `/app/${section}`;
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, {
      ...init,
      headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers },
    });
  } catch {
    throw new Error("Could not reach the Vizu service. Check that the backend is running, then retry.");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const detail = (body as { detail?: unknown }).detail;
    const message = typeof detail === "string" ? detail
      : Array.isArray(detail) ? detail.map((item) => (item as { msg?: string })?.msg ?? "Invalid request").join("; ")
      : detail && typeof detail === "object" ? JSON.stringify(detail)
      : `Request failed (${response.status})`;
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

function App() {
  const initialRoute = readRoute();
  const [section, setSection] = useState<Section>(initialRoute.section);
  const [isHome, setIsHome] = useState(initialRoute.isHome);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unknownRoute, setUnknownRoute] = useState(initialRoute.unknown);
  const dialogReturnFocus = useRef<HTMLElement | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [models, setModels] = useState<Model[]>([]);
  const [modelPolicy, setModelPolicy] = useState({ liveAvailable: false, personalSpend: false, maxCalls: 20 });
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [exports, setExports] = useState<HarborExport[]>([]);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(initialRoute.taskId);
  const [activeRunId, setActiveRunId] = useState<string | null>(initialRoute.runId);
  const [activeRun, setActiveRun] = useState<RunDetail | null>(null);
  const [apiStatus, setApiStatus] = useState<"checking" | "online" | "offline">("checking");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pageError, setPageError] = useState("");
  const [search, setSearch] = useState("");
  const [chartType, setChartType] = useState<"bar" | "line">("bar");
  const [domain, setDomain] = useState("click");
  const [questionType, setQuestionType] = useState("highest");
  const [difficulty, setDifficulty] = useState<"easy" | "medium">("easy");
  const [itemCount, setItemCount] = useState(5);
  const [seed, setSeed] = useState("");
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [selectedModelIds, setSelectedModelIds] = useState<string[]>([]);
  const [costCeiling, setCostCeiling] = useState("");
  const [confirmLive, setConfirmLive] = useState(false);
  const [usageApproved, setUsageApproved] = useState(false);
  const [exportTaskId, setExportTaskId] = useState("");

  const activeTask = tasks.find((task) => task.id === activeTaskId) ?? null;
  const activeImage = activeTask ? `${API}/api/tasks/${encodeURIComponent(activeTask.id)}/image` : "";
  const selectedModels = models.filter((model) => selectedModelIds.includes(model.id));
  const plannedCalls = selectedTaskIds.length * selectedModelIds.length;
  const projectedCost = selectedTaskIds.length * selectedModels.reduce((sum, model) => sum + model.max_cost_per_call_usd, 0);
  const filteredTasks = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return tasks;
    return tasks.filter((task) => [task.id, task.question, task.category, domainNames[task.category] ?? "", String(task.seed), task.chart_type, task.difficulty, task.question_type].join(" ").toLowerCase().includes(query));
  }, [search, tasks]);

  async function refreshAll(showLoading = false) {
    if (showLoading) setLoading(true);
    const [taskResult, runResult, modelResult, exportResult] = await Promise.allSettled([
      api<Task[]>("/api/tasks"), api<RunSummary[]>("/api/runs"), api<{ models: Model[]; live_evaluation_available: boolean; personal_spend_enabled: boolean; max_run_calls: number }>("/api/models"), api<HarborExport[]>("/api/harbor/exports"),
    ]);
    const failures = [taskResult, runResult, modelResult, exportResult].filter((result) => result.status === "rejected");
    try {
      if (taskResult.status === "fulfilled") {
        setTasks([...new Map(taskResult.value.map((task) => [task.id, task])).values()]);
        if (!activeTaskId && taskResult.value.length) setActiveTaskId(taskResult.value[0].id);
        if (!exportTaskId && taskResult.value.length) setExportTaskId(taskResult.value[0].id);
      }
      if (runResult.status === "fulfilled") setRuns(runResult.value);
      if (modelResult.status === "fulfilled") {
        setModels(modelResult.value.models);
        setModelPolicy({ liveAvailable: modelResult.value.live_evaluation_available, personalSpend: modelResult.value.personal_spend_enabled, maxCalls: modelResult.value.max_run_calls });
      }
      if (exportResult.status === "fulfilled") setExports(exportResult.value);
      if (failures.length === 4) {
        setApiStatus("offline");
        const first = failures[0] as PromiseRejectedResult;
        setPageError(first.reason instanceof Error ? first.reason.message : "Could not load workspace data.");
      } else {
        setApiStatus("online");
        setPageError(failures.length ? "Some workspace data could not be loaded. Retry to refresh it." : "");
      }
    } finally {
      setLoading(false);
    }
  }

  async function refreshRun(runId: string) {
    try {
      const [detail, summaries] = await Promise.all([api<RunDetail>(`/api/runs/${encodeURIComponent(runId)}`), api<RunSummary[]>("/api/runs")]);
      setActiveRun(detail);
      setRuns(summaries);
    } catch (error) {
      setNotice({ tone: "error", text: error instanceof Error ? error.message : "Could not refresh this run." });
    }
  }

  useEffect(() => { void refreshAll(true); if (initialRoute.runId) void refreshRun(initialRoute.runId); }, []);
  useEffect(() => {
    document.title = isHome ? "Vizu — Visual Task Factory" : `${section[0].toUpperCase()}${section.slice(1)} · Vizu`;
  });
  useEffect(() => {
    const restoreRoute = () => {
      const route = readRoute();
      setIsHome(route.isHome); setSection(route.section); setUnknownRoute(route.unknown); setPageError(""); setNotice(null); setMobileMenuOpen(false);
      if (route.taskId) setActiveTaskId(route.taskId);
      if (route.runId) { setActiveRunId(route.runId); setActiveRun(null); void refreshRun(route.runId); }
    };
    window.addEventListener("popstate", restoreRoute);
    return () => window.removeEventListener("popstate", restoreRoute);
  }, []);
  useEffect(() => {
    if (!activeRunId || !activeRun || !["queued", "running"].includes(activeRun.status)) return;
    const timer = window.setInterval(() => { void refreshRun(activeRunId); }, 2500);
    return () => window.clearInterval(timer);
  }, [activeRunId, activeRun?.status]);
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setMobileMenuOpen(false); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);
  useEffect(() => {
    if (!confirmLive) return;
    const dialog = document.querySelector<HTMLElement>("[data-live-confirm]");
    const controls = () => Array.from(dialog?.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled)") ?? []);
    dialogReturnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.querySelector<HTMLElement>("[data-dialog-cancel]")?.focus();
    const restoreFocus = () => dialogReturnFocus.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setConfirmLive(false); setUsageApproved(false); return; }
      if (event.key !== "Tab") return;
      const items = controls();
      if (!items.length) return;
      const first = items[0]; const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => { window.removeEventListener("keydown", handleKeyDown); restoreFocus(); };
  }, [confirmLive]);

  function navigate(next: Section, resourceId?: string) {
    setPageError(""); setNotice(null); setIsHome(false); setUnknownRoute(false); setSection(next);
    window.history.pushState({}, "", routeForSection(next, resourceId ?? (next === "detail" ? activeTaskId : next === "results" ? activeRunId : null)));
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    if (next === "results" && !resourceId && !activeRun && runs.length) {
      const run = runs[0]; setActiveRunId(run.id); void refreshRun(run.id);
    }
  }

  function goHome() {
    setIsHome(true); setUnknownRoute(false); setPageError(""); setNotice(null); setMobileMenuOpen(false);
    window.history.pushState({}, "", "/");
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  async function createTask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setNotice(null); setPageError("");
    try {
      const task = await api<Task>("/api/tasks/generate", { method: "POST", body: JSON.stringify({ chart_type: chartType, domain, question_type: questionType, difficulty, item_count: itemCount, ...(seed.trim() ? { seed: Number(seed) } : {}) }) });
      setTasks((previous) => [task, ...previous.filter((item) => item.id !== task.id)]);
      setActiveTaskId(task.id); setExportTaskId(task.id); navigate("detail", task.id); setNotice({ tone: "success", text: "Task generated and validation checks passed." });
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Task generation failed.");
    } finally { setBusy(false); }
  }

  function toggleTask(id: string) {
    setSelectedTaskIds((previous) => previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id]);
  }

  function toggleModel(id: string) {
    setSelectedModelIds((previous) => previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id]);
  }

  async function confirmAndStartLive() {
    if (!usageApproved) return;
    setBusy(true); setPageError("");
    try {
      const run = await api<RunDetail>("/api/runs", { method: "POST", body: JSON.stringify({ mode: "live", task_ids: selectedTaskIds, model_ids: selectedModelIds, confirm_usage: true, max_calls: modelPolicy.maxCalls, max_cost_usd: Number(costCeiling) }) });
      setActiveRun(run); setActiveRunId(run.id); setConfirmLive(false); setUsageApproved(false); navigate("results", run.id); void refreshRun(run.id);
      setNotice({ tone: "info", text: "Live run queued. No model response is shown until a provider returns one." });
    } catch (error) { setPageError(error instanceof Error ? error.message : "Live run could not be started."); setConfirmLive(false); setUsageApproved(false); }
    finally { setBusy(false); }
  }

  async function startMockPreview() {
    if (!selectedTaskIds.length) { setPageError("Select at least one task for a mock preview."); return; }
    setBusy(true); setPageError("");
    try {
      const run = await api<RunDetail>("/api/runs", { method: "POST", body: JSON.stringify({ mode: "mock", task_ids: selectedTaskIds }) });
      setActiveRun(run); setActiveRunId(run.id); navigate("results", run.id);
      setNotice({ tone: "info", text: "Mock preview created. No model was invoked and no score was generated." });
      void refreshAll();
    } catch (error) { setPageError(error instanceof Error ? error.message : "Mock preview could not be created."); }
    finally { setBusy(false); }
  }

  async function exportHarbor() {
    if (!exportTaskId) { setPageError("Choose a task to export."); return; }
    setBusy(true); setPageError("");
    try {
      const result = await api<{ status: string; target: string }>(`/api/tasks/${encodeURIComponent(exportTaskId)}/export/harbor`, { method: "POST" });
      await refreshAll();
      setNotice({ tone: "success", text: `Harbor 0.25.x package exported. Its validation status is ${result.status.replace(/_/g, " ")}.` });
    } catch (error) { setPageError(error instanceof Error ? error.message : "Harbor export failed."); }
    finally { setBusy(false); }
  }

  async function openRun(runId: string) {
    setActiveRunId(runId); setActiveRun(null); navigate("results", runId); await refreshRun(runId);
  }

  const pageTitle: Record<Section, string> = {
    overview: "Overview", create: "Create tasks", library: "Task library", detail: "Task detail",
    evaluations: "Evaluation runs", runs: "Run history", results: "Results", harbor: "Harbor export", settings: "Settings",
  };

  if (isHome) return <LandingPage apiStatus={apiStatus} onOpenWorkspace={() => navigate("overview")} onOpenSettings={() => navigate("settings")} />;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#workspace-main">Skip to workspace content</a>
      <aside className="sidebar">
        <div className="brand-row"><div className="brand-mark"><Layers3 size={18} strokeWidth={2.3} /></div><div><strong>VIZU</strong><small>VISUAL EVALUATION</small></div></div>
        <div className="workspace-picker"><div className="workspace-avatar" aria-hidden="true">V</div><div><span>Workspace</span><small>Task library and evaluations</small></div></div>
        <div className="nav-label">WORKSPACE</div>
        <nav id="main-navigation" className={`nav-list ${mobileMenuOpen ? "mobile-open" : ""}`} aria-label="Main navigation" onKeyDown={(event) => { if (event.key === "Escape") setMobileMenuOpen(false); }}>
          <button className="nav-close" onClick={() => setMobileMenuOpen(false)} aria-label="Close navigation menu"><X size={16} />Close</button>
          {sections.map(({ id, label, icon: Icon }) => <button key={id} className={`nav-item ${section === id ? "active" : ""}`} onClick={() => { navigate(id); setMobileMenuOpen(false); }} aria-current={section === id ? "page" : undefined}><Icon size={17} /><span>{label}</span>{id === "library" && <span className="nav-count">{tasks.length}</span>}{id === "runs" && <span className="nav-count">{runs.length}</span>}</button>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="budget-card"><div className="budget-icon"><LockKeyhole size={15} /></div><div><b>{modelPolicy.liveAvailable ? "Model access configured" : "Spend guard is on"}</b><small>{modelPolicy.liveAvailable ? "Explicit run approval required" : "No provider calls enabled"}</small></div><span className="on-dot" /></div>
          <div className="profile-row"><div className="profile-avatar" aria-hidden="true">V</div><div><b>Vizu</b><small>{apiStatus === "online" ? "Service connected" : apiStatus === "offline" ? "Service unavailable" : "Connecting"}</small></div></div>
        </div>
      </aside>

      <main className="main-area" id="workspace-main" tabIndex={-1}>
        <header className="topbar"><button className="menu-toggle" aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"} aria-expanded={mobileMenuOpen} aria-controls="main-navigation" onClick={() => setMobileMenuOpen((open) => !open)}>{mobileMenuOpen ? <X size={19} /> : <Menu size={19} />}</button><div className="breadcrumbs"><button className="breadcrumb-home" onClick={goHome}>Vizu</button><span className="crumb-sep">/</span><b>{pageTitle[section]}</b></div><div className="topbar-actions"><div className={`connection ${apiStatus === "online" ? "connected" : ""}`}><span />{apiStatus === "online" ? "Connected" : apiStatus === "checking" ? "Connecting" : "Unavailable"}</div><button className="icon-button" aria-label="Settings" onClick={() => navigate("settings")}><Settings2 size={18} /></button><div className="top-avatar" aria-hidden="true">V</div></div></header>
        <div className="page-content">
          <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-dot" />VIZU WORKSPACE</div><h1>{pageTitle[section]}</h1><p>{subtitle(section)}</p></div><div className="heading-actions"><button className="button button-quiet" onClick={() => void refreshAll()} disabled={loading}><RefreshCw size={15} className={loading ? "spin" : ""} />Refresh</button>{section !== "create" && <button className="button button-primary" onClick={() => navigate("create")}><Plus size={16} />New task</button>}</div></div>
          {notice && <div className={`notice ${notice.tone}`} role="status"><span>{notice.tone === "success" ? <Check size={16} /> : notice.tone === "error" ? <AlertTriangle size={16} /> : <CircleHelp size={16} />}</span><span>{notice.text}</span><button onClick={() => setNotice(null)} aria-label="Dismiss notification"><X size={15} /></button></div>}
          {(pageError || apiStatus === "offline") && <div className="error-banner" role="alert"><AlertTriangle size={16} /><div><b>{apiStatus === "offline" ? "Service unavailable" : "Action failed"}</b><span>{pageError || "Check your connection and try again."}</span></div><button className="button button-quiet" onClick={() => void refreshAll()}>Retry</button></div>}
          {loading ? <div className="loading-panel panel" role="status" aria-busy="true"><RefreshCw size={18} className="spin" /><span>Loading workspace…</span></div>
            : unknownRoute ? <Empty title="Page not found" detail="That Vizu address does not exist. Open the workspace overview or go back to the homepage." action="Open workspace" onAction={() => navigate("overview")} />
            : apiStatus === "offline" && !tasks.length && !runs.length && section !== "create" && section !== "settings" ? <Empty title="Workspace data unavailable" detail="The Vizu service could not be reached, so tasks and runs cannot be shown yet. Start the backend, then retry." action="Retry connection" onAction={() => void refreshAll(true)} />
            : renderPage()}
          <footer className="app-footer"><span><span className={`footer-dot ${apiStatus === "offline" ? "offline" : ""}`} />{apiStatus === "online" ? "All systems operational" : "Service status"}</span><span>Evaluation outputs are scored against validated task data</span><button onClick={() => navigate("settings")}><LockKeyhole size={13} />Model access</button></footer>
        </div>
      </main>
      {confirmLive && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { setConfirmLive(false); setUsageApproved(false); } }}><section className="confirm-modal" role="dialog" aria-modal="true" aria-labelledby="confirm-title" data-live-confirm><button className="modal-close" onClick={() => { setConfirmLive(false); setUsageApproved(false); }} aria-label="Close"><X size={17} /></button><div className="modal-icon"><LockKeyhole size={19} /></div><div className="section-kicker">LIVE MODEL RUN</div><h2 id="confirm-title">Confirm usage before starting</h2><p>This run will send {selectedTaskIds.length} synthetic chart image{selectedTaskIds.length === 1 ? "" : "s"} to {selectedModelIds.length} configured model{selectedModelIds.length === 1 ? "" : "s"}. Provider usage may incur charges or use organizer credits.</p><div className="confirm-breakdown"><span>Maximum calls</span><b>{plannedCalls}</b><span>Configured cost ceiling</span><b>${Number(costCeiling || 0).toFixed(4)}</b><span>Source</span><b>{selectedModels.map((model) => model.billing_source).filter((value, index, all) => all.indexOf(value) === index).join(", ") || "Configured credits"}</b></div><label className="confirm-check"><input type="checkbox" checked={usageApproved} onChange={(event) => setUsageApproved(event.target.checked)} /><span>I approve this usage ceiling for this run.</span></label><div className="modal-actions"><button className="button button-quiet" data-dialog-cancel onClick={() => { setConfirmLive(false); setUsageApproved(false); }}>Cancel</button><button className="button button-primary" disabled={busy || !usageApproved || !costCeiling || Number(costCeiling) < projectedCost} onClick={() => void confirmAndStartLive()}>{busy ? "Starting…" : "Confirm and run"}</button></div><small className="modal-footnote">Personal-account spending remains disabled unless the server owner explicitly enables it.</small></section></div>}
    </div>
  );

  function renderPage() {
    switch (section) {
      case "overview": return <Overview tasks={tasks} runs={runs} models={models} onTask={(id) => { setActiveTaskId(id); navigate("detail", id); }} onRun={openRun} onNavigate={navigate} />;
      case "create": return <CreateTask offline={apiStatus === "offline"} chartType={chartType} setChartType={setChartType} domain={domain} setDomain={setDomain} questionType={questionType} setQuestionType={setQuestionType} difficulty={difficulty} setDifficulty={setDifficulty} itemCount={itemCount} setItemCount={setItemCount} seed={seed} setSeed={setSeed} busy={busy} onSubmit={createTask} />;
      case "library": return <TaskLibrary tasks={filteredTasks} query={search} setQuery={setSearch} onTask={(id) => { setActiveTaskId(id); navigate("detail", id); }} onCreate={() => navigate("create")} />;
      case "detail": return <TaskDetail task={activeTask} requestedId={activeTaskId} imageUrl={activeImage} onLibrary={() => navigate("library")} onEvaluate={() => { if (activeTask) setSelectedTaskIds((old) => old.includes(activeTask.id) ? old : [...old, activeTask.id]); navigate("evaluations"); }} onExport={() => { if (activeTask) setExportTaskId(activeTask.id); navigate("harbor"); }} />;
      case "evaluations": return <Evaluations tasks={tasks} models={models} policy={modelPolicy} selectedTaskIds={selectedTaskIds} toggleTask={toggleTask} selectedModelIds={selectedModelIds} toggleModel={toggleModel} costCeiling={costCeiling} setCostCeiling={setCostCeiling} busy={busy} onLive={() => { if (!selectedTaskIds.length || !selectedModelIds.length) { setPageError("Select tasks and at least one available model before continuing."); return; } setUsageApproved(false); setConfirmLive(true); }} onMock={() => void startMockPreview()} onCreate={() => navigate("create")} />;
      case "runs": return <RunHistory runs={runs} models={models} onRun={openRun} onEvaluation={() => navigate("evaluations")} />;
      case "results": return <Results run={activeRun} tasks={tasks} loading={!activeRun && Boolean(activeRunId)} onRefresh={() => activeRunId && void refreshRun(activeRunId)} onHistory={() => navigate("runs")} onEvaluations={() => navigate("evaluations")} />;
      case "harbor": return <HarborPage tasks={tasks} exports={exports} taskId={exportTaskId} setTaskId={setExportTaskId} busy={busy} onExport={exportHarbor} onCreate={() => navigate("create")} />;
      case "settings": return <SettingsPage models={models} policy={modelPolicy} apiStatus={apiStatus} />;
    }
  }
}

function subtitle(section: Section) {
  const copy: Record<Section, string> = {
    overview: "A current view of generated tasks and completed evaluation runs.",
    create: "Configure chart tasks from structured data and a reproducible seed.",
    library: "Search generated tasks and review their evidence and validation status.",
    detail: "Inspect the image, question, generation record, and answer validation.",
    evaluations: "Choose tasks and approved multimodal models for a controlled run.",
    runs: "Review submitted evaluations, responses, and usage.",
    results: "Inspect model responses, deterministic scores, errors, latency, and usage.",
    harbor: "Export task folders targeted at Harbor 0.25.x and review validation status.",
    settings: "Review available models, usage controls, and privacy details.",
  };
  return copy[section];
}

function Overview({ tasks, runs, models, onTask, onRun, onNavigate }: { tasks: Task[]; runs: RunSummary[]; models: Model[]; onTask: (id: string) => void; onRun: (id: string) => void; onNavigate: (section: Section) => void }) {
  const liveRuns = runs.filter((run) => run.mode === "live" && run.accuracy !== null);
  const latest = runs[0];
  const accuracy = liveRuns.length ? liveRuns.reduce((sum, run) => sum + (run.accuracy ?? 0), 0) / liveRuns.length : null;
  return <>
    <div className="metric-grid"><Metric icon={<ImageIcon size={16} />} label="Validated tasks" value={tasks.filter((task) => task.validation?.valid).length} detail={`${tasks.length} total in your library`} tone="blue" /><Metric icon={<FlaskConical size={16} />} label="Completed evaluations" value={liveRuns.length} detail="Model runs with scored responses" tone="violet" /><Metric icon={<Target size={16} />} label="Observed accuracy" value={accuracy === null ? "—" : `${Math.round(accuracy * 100)}%`} detail={accuracy === null ? "Results appear after an evaluation" : "Mean across completed runs"} tone="green" /><Metric icon={<Boxes size={16} />} label="Available models" value={models.filter((model) => model.ready).length} detail={models.some((model) => model.ready) ? "Ready for evaluation" : "No models available"} tone="amber" /></div>
    <section className="overview-grid"><div className="panel content-panel"><PanelTitle kicker="RECENT TASKS" title="Task library" action="View library" onAction={() => onNavigate("library")} />{tasks.length ? <div className="compact-list">{tasks.slice(0, 5).map((task) => <button key={task.id} className="compact-row" onClick={() => onTask(task.id)}><span className="mini-chart"><BarChart3 size={15} /></span><span className="row-grow"><b>{domainNames[task.category] ?? task.category} · {task.chart_type} chart</b><small>{task.question}</small></span><ValidationPill valid={task.validation?.valid} /><ArrowRight size={15} /></button>)}</div> : <Empty title="No tasks yet" detail="Create a chart task to build your evaluation library." action="Create first task" onAction={() => onNavigate("create")} />}</div><div className="panel content-panel"><PanelTitle kicker="RUN ACTIVITY" title="Latest evaluations" action="View history" onAction={() => onNavigate("runs")} />{runs.length ? <div className="compact-list">{runs.slice(0, 5).map((run) => <button key={run.id} className="compact-row" onClick={() => onRun(run.id)}><span className="run-mark live"><Activity size={15} /></span><span className="row-grow"><b>{run.mode === "mock_preview" ? "Mock preview · no model run" : `${run.scored_count} scored responses`}</b><small>{formatDate(run.created_at)} · {run.status.replace(/_/g, " ")}</small></span><StatusPill status={run.status} /><ArrowRight size={15} /></button>)}</div> : <Empty title="No evaluations yet" detail="Choose validated tasks and run an available model." action="Set up evaluation" onAction={() => onNavigate("evaluations")} />}</div></section>
    <section className="panel callout-row"><div className="callout-icon"><ShieldCheck size={19} /></div><div><b>Task answers are scored consistently</b><p>{models.some((model) => model.ready) ? "Available models require a usage review before evaluation starts." : "Model evaluations will be available when a model is configured for this workspace."}</p></div><button className="button button-primary" onClick={() => onNavigate("evaluations")}>Start an evaluation<ArrowRight size={14} /></button><span className="sr-only">{latest ? `Most recent run status: ${latest.status}` : "No previous runs"}</span></section>
  </>;
}

function CreateTask(props: {
  offline: boolean;
  chartType: "bar" | "line"; setChartType: (v: "bar" | "line") => void; domain: string; setDomain: (v: string) => void;
  questionType: string; setQuestionType: (v: string) => void; difficulty: "easy" | "medium"; setDifficulty: (v: "easy" | "medium") => void;
  itemCount: number; setItemCount: (v: number) => void; seed: string; setSeed: (v: string) => void; busy: boolean; onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
}) {
  return <section className="form-layout">
    <form className="panel form-panel" onSubmit={props.onSubmit}>
      <PanelTitle kicker="GENERATION SPEC" title="Configure a task family" />
      <div className="form-grid">
        <Field label="Chart type"><select value={props.chartType} onChange={(e) => { const value = e.target.value as "bar" | "line"; props.setChartType(value); props.setQuestionType(value === "bar" ? "highest" : "trend"); }}><option value="bar">Bar chart</option>{props.domain !== "click" && <option value="line">Line chart</option>}</select></Field>
        <Field label="Task data source"><select value={props.domain} onChange={(e) => { const value = e.target.value; props.setDomain(value); if (value === "click") { props.setChartType("bar"); props.setQuestionType("highest"); } }}><option value="click">Click · pinned source modules</option><option value="demand">Synthetic operations · demand</option><option value="inventory">Synthetic operations · inventory</option><option value="service">Synthetic operations · service</option></select></Field>
        <Field label="Question type"><select value={props.questionType} onChange={(e) => props.setQuestionType(e.target.value)}>{props.chartType === "bar" ? <><option value="highest">Find unique maximum</option><option value="difference">Compare maximum and minimum</option></> : <option value="trend">Read net trend</option>}</select></Field>
        <Field label="Difficulty"><select value={props.difficulty} onChange={(e) => props.setDifficulty(e.target.value as "easy" | "medium")}><option value="easy">Easy · wider value spread</option><option value="medium">Medium · closer comparisons</option></select></Field>
        <Field label="Number of data points"><select value={props.itemCount} onChange={(e) => props.setItemCount(Number(e.target.value))}>{[3,4,5,6,7,8].map((n) => <option key={n} value={n}>{n} points</option>)}</select></Field>
        <Field label="Random seed"><input value={props.seed} onChange={(e) => props.setSeed(e.target.value.replace(/[^0-9]/g, "").slice(0, 10))} inputMode="numeric" pattern="[0-9]*" maxLength={10} aria-describedby="seed-hint" placeholder="Leave blank for a generated seed" /></Field>
      </div>
      <p className="field-hint" id="seed-hint">Same settings + same seed reproduce the same task. Leave the seed blank to generate one.</p>
      {props.domain === "click" && <p className="field-hint">Chart values are computed from the pinned Click source modules. The evaluated model still sees only the chart and question.</p>}
      <div className="form-actions"><button className="button button-primary" type="submit" disabled={props.busy || props.offline}>{props.busy ? <RefreshCw size={15} className="spin" /> : <Sparkles size={15} />}{props.busy ? "Generating and validating…" : "Generate visual task"}</button><span>{props.offline ? "Service unavailable — generation is disabled until the backend is reachable." : "Charts from structured data. No image service required."}</span></div>
    </form>
    <aside className="panel form-aside"><PanelTitle kicker="VALIDATION RULES" title="Evidence before export" /><ul className="check-list"><li><Check size={14} />Unique answer calculated from source data</li><li><Check size={14} />Directly labeled values checked for legibility</li><li><Check size={14} />Ties and uninformative images rejected</li><li><Check size={14} />Reference answer not included in model input</li></ul><div className="note-card"><ShieldCheck size={16} /><span>The task image and question are the only inputs sent to a model; reference values are used for scoring. This workspace has no sign-in, so only run it somewhere trusted.</span></div></aside>
  </section>;
}
function TaskLibrary({ tasks, query, setQuery, onTask, onCreate }: { tasks: Task[]; query: string; setQuery: (v: string) => void; onTask: (id: string) => void; onCreate: () => void }) {
  return <section className="panel content-panel"><div className="library-toolbar"><label className="search-box"><Search size={16} /><input aria-label="Search tasks" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search question, category, seed, or type" /></label><span className="muted-count">{tasks.length} task{tasks.length === 1 ? "" : "s"}</span></div>{tasks.length ? <div className="task-grid">{tasks.map((task) => <button className="task-card" key={task.id} onClick={() => onTask(task.id)}><TaskThumb task={task} /><div className="task-card-meta"><span className="kind-tag">{task.chart_type} chart</span><ValidationPill valid={task.validation?.valid} /></div><b>{domainNames[task.category] ?? task.category} · {questionNames[task.question_type]}</b><p>{task.question}</p><small>Seed {task.seed} · {task.difficulty} · {task.id.slice(0, 8)}</small></button>)}</div> : query ? <Empty title="No matching tasks" detail="Try a shorter search or clear the query." action="Clear search" onAction={() => setQuery("")} /> : <Empty title="Your task library is empty" detail="Generate your first visual task from structured chart data." action="Create a task" onAction={onCreate} />}</section>;
}

function TaskThumb({ task }: { task: Task }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className="task-thumb-fallback"><ImageIcon size={18} />Chart image unavailable</span>;
  return <img src={`${API}/api/tasks/${encodeURIComponent(task.id)}/image`} alt={`${task.chart_type} chart for ${domainNames[task.category] ?? task.category}`} loading="lazy" onError={() => setFailed(true)} />;
}

function TaskDetail({ task, requestedId, imageUrl, onLibrary, onEvaluate, onExport }: { task: Task | null; requestedId: string | null; imageUrl: string; onLibrary: () => void; onEvaluate: () => void; onExport: () => void }) {
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => { setImageFailed(false); }, [task?.id]);
  if (!task) return requestedId
    ? <Empty title="Task not found" detail={`No task with id ${requestedId} exists in this workspace. It may have been removed, or the link is wrong.`} action="Open library" onAction={onLibrary} />
    : <Empty title="Choose a task" detail="Select one from the task library or generate a new task." action="Open library" onAction={onLibrary} />;
  return <div className="detail-layout"><section className="panel detail-main"><div className="preview-meta"><span className="kind-tag">{task.chart_type} chart</span><span className="domain-tag">{domainNames[task.category] ?? task.category}</span><span className="difficulty-tag">{task.difficulty}</span><span className="seed-tag">Seed {task.seed}</span></div><div className="detail-image">{imageFailed ? <div className="image-fallback" role="img" aria-label="Chart image unavailable"><ImageIcon size={22} /><span>Chart image could not be loaded. Refresh to retry.</span></div> : <img src={imageUrl} alt={`Generated ${task.chart_type} chart for ${domainNames[task.category] ?? task.category}`} onError={() => setImageFailed(true)} />}</div><div className="question-block detail-question"><div className="question-icon"><Eye size={16} /></div><div><small>QUESTION · {questionNames[task.question_type]}</small><h3>{task.question}</h3></div></div><div className="detail-actions"><button className="button button-primary" onClick={onEvaluate}><FlaskConical size={15} />Add to evaluation</button><button className="button button-quiet" onClick={onExport}><FileDown size={15} />Export Harbor task</button></div></section><aside className="detail-side"><section className="panel content-panel"><PanelTitle kicker="TASK VALIDATION" title="Image evidence" /><ValidationPill valid={task.validation?.valid} /><dl className="definition-list"><dt>Image size</dt><dd>{task.validation?.image_width} × {task.validation?.image_height}</dd><dt>Values visible</dt><dd>{task.validation?.visible_values ? "Yes" : "No"}</dd><dt>Unique answer</dt><dd>{task.validation?.unique_answer ? "Yes" : "No"}</dd><dt>Image hash</dt><dd className="hash-value">{task.image_sha256.slice(0, 16)}…</dd></dl></section><section className="panel content-panel"><PanelTitle kicker="GENERATION" title="Reproducibility" /><pre className="json-preview">{JSON.stringify(task.generation_settings, null, 2)}</pre><small className="subtle">{task.created_at ? formatDate(task.created_at) : ""} · {task.id}</small></section></aside></div>;
}

function Evaluations(props: {
  tasks: Task[]; models: Model[]; policy: { liveAvailable: boolean; personalSpend: boolean; maxCalls: number };
  selectedTaskIds: string[]; toggleTask: (id: string) => void; selectedModelIds: string[]; toggleModel: (id: string) => void;
  costCeiling: string; setCostCeiling: (value: string) => void; busy: boolean; onLive: () => void; onMock: () => void; onCreate: () => void;
}) {
  const [selectMessage, setSelectMessage] = useState("");
  const chosenModels = props.models.filter((model) => props.selectedModelIds.includes(model.id));
  const calls = props.selectedTaskIds.length * props.selectedModelIds.length;
  const estimate = props.selectedTaskIds.length * chosenModels.reduce((sum, model) => sum + model.max_cost_per_call_usd, 0);
  const costValue = Number(props.costCeiling);
  const costValid = props.costCeiling.trim() !== "" && Number.isFinite(costValue) && costValue >= estimate;
  const invalidSelected = props.tasks.filter((task) => props.selectedTaskIds.includes(task.id) && !task.validation?.valid).length;
  const allSelected = props.tasks.length > 0 && props.tasks.every((task) => props.selectedTaskIds.includes(task.id));
  const reviewBlocker = !props.policy.liveAvailable ? "Live evaluation is unavailable: no provider is configured on the server."
    : !props.selectedTaskIds.length ? "Select at least one task to continue."
    : !props.selectedModelIds.length ? "Select at least one available model to continue."
    : calls > props.policy.maxCalls ? `${calls} planned calls exceed the workspace limit of ${props.policy.maxCalls}.`
    : !costValid ? `Enter a maximum cost of at least $${estimate.toFixed(4)} to cover the configured per-call ceilings.`
    : "";
  return <div className="evaluation-layout"><section className="panel content-panel"><PanelTitle kicker="1 · TASK SET" title="Choose tasks" /><div className="select-actions"><button className="text-button" onClick={() => {
      if (allSelected) { props.selectedTaskIds.forEach((id) => props.toggleTask(id)); setSelectMessage(""); return; }
      const room = Math.max(0, 50 - props.selectedTaskIds.length);
      const toAdd = props.tasks.filter((task) => !props.selectedTaskIds.includes(task.id)).slice(0, room);
      toAdd.forEach((task) => props.toggleTask(task.id));
      setSelectMessage(props.tasks.length > 50 ? "Selection is capped at 50 tasks per run." : "");
    }}>{allSelected ? "Clear selection" : "Select all"}</button><span>{props.selectedTaskIds.length} selected</span></div>
    {selectMessage && <p className="field-hint" role="status">{selectMessage}</p>}
    {invalidSelected > 0 && <div className="warning-inline"><AlertTriangle size={14} />{invalidSelected} selected task{invalidSelected === 1 ? " needs" : "s need"} review — validation did not pass.</div>}{props.tasks.length ? <div className="selection-list">{props.tasks.map((task) => <label className="selection-row" key={task.id}><input type="checkbox" checked={props.selectedTaskIds.includes(task.id)} onChange={() => props.toggleTask(task.id)} /><span className="selection-chart"><BarChart3 size={15} /></span><span className="row-grow"><b>{domainNames[task.category]} · {task.chart_type} · {task.difficulty}</b><small>{task.question}</small></span><ValidationPill valid={task.validation?.valid} /></label>)}</div> : <Empty title="No tasks available" detail="Create and validate tasks before selecting a run." action="Create a task" onAction={props.onCreate} />}</section><div className="evaluation-side"><section className="panel content-panel"><PanelTitle kicker="2 · MODELS" title="Select models" /><p className="muted-copy">Choose the models to evaluate. A usage review is required before any provider request starts.</p>{props.models.length ? <div className="model-list">{props.models.map((model) => <label className={`model-row ${!model.ready ? "disabled" : ""}`} key={model.id}><input type="checkbox" checked={props.selectedModelIds.includes(model.id)} disabled={!model.ready} onChange={() => props.toggleModel(model.id)} /><span className="model-avatar"><ImageIcon size={15} /></span><span className="row-grow"><b>{model.label}</b><small>{model.provider} · {model.model}</small><small>{model.ready ? `${model.billing_source} · up to $${model.max_cost_per_call_usd.toFixed(4)}/call` : humanReason(model.disabled_reason)}</small></span><span className={`model-ready ${model.ready ? "" : "not-ready"}`}>{model.ready ? "Ready" : "Unavailable"}</span></label>)}</div> : <div className="empty-inline"><LockKeyhole size={16} /><span>No models are available for this workspace.</span></div>}{props.policy.personalSpend && <div className="warning-inline"><AlertTriangle size={14} />This workspace allows personal-account charges.</div>}<label className="field cost-field"><span>Maximum cost (USD)</span><input type="number" min="0" step="0.0001" value={props.costCeiling} onChange={(e) => props.setCostCeiling(e.target.value)} placeholder={estimate ? estimate.toFixed(4) : "0.0000"} aria-describedby="cost-hint" /><small id="cost-hint">Required. Enter at least ${estimate.toFixed(4)} — the configured maximum across {calls} planned call{calls === 1 ? "" : "s"}. Actual usage is reported when returned by the provider.</small></label></section><section className="panel run-summary"><div className="section-kicker">RUN SUMMARY</div><div className="summary-row"><span>Selected tasks</span><b>{props.selectedTaskIds.length}</b></div><div className="summary-row"><span>Selected models</span><b>{props.selectedModelIds.length}</b></div><div className="summary-row"><span>Planned calls</span><b>{calls}</b></div><div className="summary-row"><span>Workspace limit</span><b>{props.policy.maxCalls} calls</b></div><div className="divider" /><button className="button button-primary full-button" disabled={props.busy || Boolean(reviewBlocker)} onClick={props.onLive}><LockKeyhole size={14} />Review usage</button>
    {reviewBlocker ? <small role="status">{reviewBlocker}</small> : <small>Provider requests begin only after you confirm the usage summary.</small>}
    <div className="divider" />
    <button className="button button-quiet full-button" disabled={props.busy || !props.selectedTaskIds.length} onClick={props.onMock}><Eye size={14} />Mock preview (no model)</button>
    <small>Preview only: creates a labelled mock run for the selected tasks. No model is invoked and no score is generated.</small></section></div></div>;
}

function RunHistory({ runs, models, onRun, onEvaluation }: { runs: RunSummary[]; models: Model[]; onRun: (id: string) => void; onEvaluation: () => void }) {
  const modelNames = Object.fromEntries(models.map((model) => [model.id, model.label]));
  return <section className="panel content-panel"><div className="section-header"><PanelTitle kicker="EVALUATIONS" title="Evaluation history" /><span className="muted-count">{runs.length} runs</span></div>{runs.length ? <div className="history-panel"><div className="history-table-head run-columns"><span>Run</span><span>Models</span><span>Tasks</span><span>Status</span><span>Accuracy</span></div>{runs.map((run) => <button className="history-row run-columns" key={run.id} onClick={() => onRun(run.id)}><span className="history-name"><span className="run-mark live"><Activity size={14} /></span><span><b>{run.mode === "mock_preview" ? "Mock preview" : "Run"} {run.id.slice(0, 8)}</b><small>{formatDate(run.created_at)}{run.mode === "mock_preview" ? " · no model invoked" : ""}</small></span></span><span className="history-question">{run.model_ids.map((id) => modelNames[id] ?? id).join(", ")}</span><span className="history-question">{run.task_ids.length} task{run.task_ids.length === 1 ? "" : "s"}</span><span><StatusPill status={run.status} /></span><span className="history-question">{run.mode === "mock_preview" ? "No score" : run.accuracy === null ? "—" : `${Math.round(run.accuracy * 100)}%`}</span></button>)}</div> : <Empty title="No runs yet" detail="Choose validated tasks and run an available model." action="Configure evaluation" onAction={onEvaluation} />}</section>;
}

function Results({ run, tasks, loading, onRefresh, onHistory, onEvaluations }: { run: RunDetail | null; tasks: Task[]; loading: boolean; onRefresh: () => void; onHistory: () => void; onEvaluations: () => void }) {
  if (loading) return <div className="loading-panel panel" role="status" aria-busy="true"><RefreshCw size={18} className="spin" /><span>Loading run details…</span></div>;
  if (!run) return <Empty title="No run selected" detail="Choose a run from history, or set up a new evaluation." action="Open run history" onAction={onHistory} />;
  const isMock = run.mode === "mock_preview";
  const taskById = Object.fromEntries(tasks.map((task) => [task.id, task]));
  const scored = run.results.filter((result) => result.score !== null && !result.error);
  const correct = scored.filter((result) => result.score?.correct).length;
  const errors = run.results.filter((result) => result.error);
  return <>
    <section className="results-summary">
      <div className="panel result-hero"><div className="section-kicker">{isMock ? "MOCK PREVIEW · NO MODEL INVOKED" : `LIVE EVALUATION · ${run.status.replace(/_/g, " ").toUpperCase()}`}</div><h2>{isMock ? "Mock preview" : run.status === "running" || run.status === "queued" ? "Run in progress" : "Evaluation results"}</h2><p>{isMock ? (run.message ?? "Preview only. No model was invoked and no response or score was generated.") : `Prompt version ${run.prompt_version ?? "—"} · ${run.model_ids.length} model${run.model_ids.length === 1 ? "" : "s"} · ${run.task_ids.length} tasks`}</p><div className="result-hero-bottom"><StatusPill status={run.status} /><button className="text-button" onClick={onRefresh}><RefreshCw size={14} />Refresh run</button></div></div>
      <Metric icon={<Target size={15} />} label="Accuracy" value={isMock ? "No score" : scored.length ? `${Math.round(correct / scored.length * 100)}%` : "No score"} detail={isMock ? "Mock preview — nothing was scored" : scored.length ? `${correct} correct of ${scored.length} scored` : "No completed responses"} tone="green" />
      <Metric icon={<AlertTriangle size={15} />} label="Errors" value={isMock ? "—" : errors.length} detail={isMock ? "No provider calls were made" : "Failed or unscored calls"} tone="amber" />
      <Metric icon={<Clock3 size={15} />} label="Usage" value={isMock ? "None" : `${run.usage?.input_tokens ?? "—"} in / ${run.usage?.output_tokens ?? "—"} out`} small={!isMock} detail={isMock ? "No usage or cost" : run.usage?.cost_usd == null ? "Usage or cost unavailable" : `$${run.usage.cost_usd.toFixed(4)} estimated`} tone="blue" />
    </section>
    <section className="panel content-panel"><PanelTitle kicker="TASK-LEVEL RECORDS" title={isMock ? "Preview tasks" : "Responses and errors"} />{isMock ? <div className="mock-preview-note"><Eye size={16} /><div><b>This is a mock preview, not a result.</b><p>{run.task_ids.length} task{run.task_ids.length === 1 ? " was" : "s were"} selected. No model saw the chart, no answer was returned, and there is no score. Run a live evaluation with a configured model to get real responses.</p><button className="button button-primary" onClick={onEvaluations}>Set up live evaluation<ArrowRight size={14} /></button></div></div> : run.results.length ? <div className="result-list">{run.results.map((result, index) => {
      const task = taskById[result.task_id];
      const responseStatus = result.score?.response_status;
      return <article className="result-card" key={`${result.task_id}-${result.model_id}-${index}`}>
        <header><div><b>{task ? `${domainNames[task.category]} · ${questionNames[task.question_type]}` : result.task_id.slice(0, 8)}</b><small>{result.provider} · {result.model}</small></div>{result.error ? <StatusPill status="failed" /> : responseStatus === "malformed" || responseStatus === "missing" ? <StatusPill status={responseStatus} /> : result.score ? <span className={`outcome-pill ${result.score.correct ? "correct" : "incorrect"}`}>{result.score.correct ? "Correct" : "Incorrect"} · {Math.round(result.score.score * 100)}%</span> : <StatusPill status="running" />}</header>
        {task && <p className="result-question">{task.question}</p>}
        {result.error ? <div className="result-error"><AlertTriangle size={15} /><span>{result.error}</span></div> : responseStatus === "missing" ? <div className="result-error"><AlertTriangle size={15} /><span>Provider returned an empty answer.</span></div> : responseStatus === "malformed" ? <div className="result-error"><AlertTriangle size={15} /><span>Response did not match the required JSON schema.</span><pre>{result.response}</pre></div> : result.response ? <div className="response-grid"><div><small>MODEL RESPONSE</small><pre>{result.response}</pre></div></div> : <div className="loading-inline"><RefreshCw size={14} className="spin" />Waiting for provider response…</div>}
        <footer><span>{result.latency_ms === null ? "Latency unavailable" : `${result.latency_ms} ms`}</span><span>{result.usage?.input_tokens ?? "—"} input tokens</span><span>{result.usage?.output_tokens ?? "—"} output tokens</span><span>{result.usage?.cost_usd == null ? "Cost unavailable" : `$${result.usage.cost_usd.toFixed(4)} estimated`}</span></footer>
      </article>;
    })}</div> : <div className="loading-inline" role="status"><RefreshCw size={14} className="spin" />Waiting for task results…</div>}</section>
  </>;
}

function HarborPage({ tasks, exports, taskId, setTaskId, busy, onExport, onCreate }: { tasks: Task[]; exports: HarborExport[]; taskId: string; setTaskId: (v: string) => void; busy: boolean; onExport: () => void; onCreate: () => void }) {
  return <div className="harbor-layout"><section className="panel content-panel"><PanelTitle kicker="HARBOR 0.25.X" title="Export a visual task" /><p className="muted-copy">Create a Harbor package with a model-visible chart, private verifier data, and an Oracle solution.</p><Field label="Task"><select value={taskId} onChange={(e) => setTaskId(e.target.value)}><option value="">Choose a task</option>{tasks.map((task) => <option key={task.id} value={task.id}>{domainNames[task.category]} · {task.chart_type} · {task.id.slice(0, 8)}</option>)}</select></Field><div className="package-tree"><b>Package contents</b><code>task.toml</code><code>instruction.md</code><code>environment/Dockerfile</code><code>environment/workspace/chart.png</code><code>tests/test.sh + hidden reference.json</code><code>solution/solve.sh</code></div><div className="security-note"><LockKeyhole size={15} /><span>In the exported package, the reference answer lives in verifier data (tests/) and is excluded from the model workspace.</span></div><button className="button button-primary" onClick={onExport} disabled={busy || !taskId}><ArrowDownToLine size={15} />{busy ? "Exporting…" : "Export package"}</button></section><section className="panel content-panel"><PanelTitle kicker="EXPORTED PACKAGES" title="Export history" />{exports.length ? <div className="compact-list">{exports.map((bundle) => <article className="compact-row export-row" key={bundle.task_id}><span className="export-icon"><Boxes size={15} /></span><span className="row-grow"><b>{bundle.task_name}</b><small>{formatDate(bundle.created_at)}</small></span><StatusPill status={bundle.status} /></article>)}</div> : <Empty title="No exports yet" detail={tasks.length ? "Export a validated task to create a package." : "Create a task first, then export it as a Harbor package."} action={tasks.length ? "" : "Create a task"} onAction={onCreate} />}<div className="command-card"><div className="section-kicker">PACKAGE VALIDATION</div><small>Export status indicates package creation. Run validation with Harbor before distributing the package.</small></div></section></div>;
}

function SettingsPage({ models, policy, apiStatus }: { models: Model[]; policy: { liveAvailable: boolean; personalSpend: boolean; maxCalls: number }; apiStatus: string }) {
  return <div className="settings-layout">
    <section className="panel content-panel">
      <PanelTitle kicker="MODEL ACCESS" title="Evaluation availability" />
      <p className="muted-copy">Models available to this workspace are listed here. Providers are configured on the server through environment variables — there is no provider setup in this UI, and credentials are never displayed.</p>
      {models.length ? <div className="model-list settings-models">{models.map((model) => <div className="model-row" key={model.id}><span className="model-avatar"><ImageIcon size={15} /></span><span className="row-grow"><b>{model.label}</b><small>{model.provider} · {model.model}</small><small>{model.ready ? `Maximum $${model.max_cost_per_call_usd.toFixed(4)} per call` : humanReason(model.disabled_reason)}</small></span><span className={`model-ready ${model.ready ? "" : "not-ready"}`}>{model.ready ? "Available" : "Unavailable"}</span></div>)}</div> : <div className="empty-inline"><LockKeyhole size={16} /><span>No evaluation models are currently available. Configure a provider in the server environment, then refresh.</span></div>}
      <div className="settings-status"><span>Service status</span><StatusPill status={apiStatus === "online" ? "complete" : apiStatus === "checking" ? "checking" : "failed"} /><span>Evaluation access</span><b>{policy.liveAvailable ? "Available" : "Unavailable"}</b><span>Maximum calls per run</span><b>{policy.maxCalls}</b></div>
    </section>
    <section className="panel content-panel">
      <PanelTitle kicker="PRIVACY & USAGE" title="How evaluations work" />
      <ol className="setup-steps"><li><b>Review before running</b><span>You see the selected tasks, models, call count, and maximum cost before confirming.</span></li><li><b>Responses are scored consistently</b><span>Each model response is checked against the validated answer for its task.</span></li><li><b>Credentials stay on the server</b><span>Provider credentials come from the server environment and are never sent to your browser.</span></li></ol>
      <div className="security-note"><ShieldCheck size={15} /><span>Evaluation requests include the selected chart and question; reference answers are not sent to models and are used for scoring. This workspace has no sign-in, so only run it somewhere trusted.</span></div>
    </section>
  </div>;
}

function Metric({ icon, label, value, detail, tone, small }: { icon: React.ReactNode; label: string; value: string | number; detail: string; tone: string; small?: boolean }) {
  return <div className="metric-card"><div className={`metric-icon ${tone}`}>{icon}</div><div className="metric-label">{label}</div><div className={`metric-value${small ? " metric-value-small" : ""}`}>{value}</div><div className="metric-detail">{detail}</div></div>;
}
function PanelTitle({ kicker, title, action, onAction }: { kicker: string; title: string; action?: string; onAction?: () => void }) { return <div className="panel-title-row"><div><div className="section-kicker">{kicker}</div><h2>{title}</h2></div>{action && <button className="text-button" onClick={onAction}>{action}<ArrowRight size={14} /></button>}</div>; }
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="field"><span>{label}</span>{children}</label>; }
function Empty({ title, detail, action, onAction }: { title: string; detail: string; action: string; onAction: () => void }) { return <div className="empty-state"><div className="empty-icon"><Database size={20} /></div><h3>{title}</h3><p>{detail}</p>{action && <button className="button button-primary" onClick={onAction}>{action}<ArrowRight size={14} /></button>}</div>; }
function ValidationPill({ valid }: { valid?: boolean }) { return <span className={`validation-pill ${valid ? "pass" : "fail"}`}><span />{valid ? "Validated" : "Needs review"}</span>; }
function StatusPill({ status }: { status: string }) { const normalized = status.toLowerCase(); const label = normalized.replace(/_/g, " "); const tone = ["complete", "completed"].includes(normalized) ? "good" : ["partial", "running", "queued", "checking", "mock_preview", "exported_schema_aligned_not_run"].includes(normalized) ? "pending" : ["failed", "error", "malformed", "missing"].includes(normalized) ? "bad" : "neutral"; return <span className={`status-badge ${tone}`}><span className="status-dot" aria-hidden="true" />{label}</span>; }
function humanReason(reason: string | null) { const copy: Record<string, string> = { endpoint_not_configured: "Endpoint missing", credential_not_configured: "Credential missing", personal_spend_disabled: "Personal spend blocked", per_call_cost_ceiling_required: "Cost ceiling required", endpoint_must_use_https_or_loopback_http: "Unsafe endpoint", invalid_output_token_limit: "Invalid output limit" }; return reason ? copy[reason] ?? "Not ready" : "Not ready"; }
function formatDate(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" }); }

export default App;
