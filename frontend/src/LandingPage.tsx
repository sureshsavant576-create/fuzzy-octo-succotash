import { useEffect, useState } from "react";
import {
  ArrowRight, ArrowUpRight, BarChart3, Boxes, Database, Layers3,
  LockKeyhole, Menu, X,
} from "lucide-react";
import "./landing.css";

type LandingPageProps = {
  apiStatus: "checking" | "online" | "offline";
  onOpenWorkspace: () => void;
  onOpenSettings: () => void;
};

const useCases = [
  { id: "click", title: "Click", metric: "Repository", copy: "Chart values computed from the pinned Click source modules.", benefits: ["Real source data", "Unique maximum", "Reproducible seed"] },
  { id: "demand", title: "Demand", metric: "Orders", copy: "Compare demand across regions and time periods.", benefits: ["Peak values", "Period changes", "Trend reading"] },
  { id: "inventory", title: "Inventory", metric: "Stock", copy: "Read stock levels and identify gaps in a dashboard.", benefits: ["Highest levels", "Stock gaps", "Clear evidence"] },
  { id: "service", title: "Service", metric: "Tickets", copy: "Read service trends and measure change over time.", benefits: ["Ticket volume", "Net change", "Trend reading"] },
];

export default function LandingPage({ apiStatus, onOpenWorkspace, onOpenSettings }: LandingPageProps) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeUseCase, setActiveUseCase] = useState("click");
  const currentUseCase = useCases.find((item) => item.id === activeUseCase) ?? useCases[0];

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setMenuOpen(false); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  function goTo(id: string) {
    setMenuOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }

  return (
    <div className="editorial-site">
      <a className="skip-link" href="#top">Skip to content</a>
      <div className="editorial-guides" aria-hidden="true"><span /><span /><span /></div>
      <header className={`editorial-header ${scrolled ? "is-scrolled" : ""}`}>
        <a className="editorial-brand" href="#top" aria-label="Vizu home" onClick={(event) => { event.preventDefault(); goTo("top"); }}>
          <span className="vizu-logo-icon"><Layers3 size={16} strokeWidth={2} /></span><span>VIZU</span>
        </a>
        <nav id="editorial-nav" className={`editorial-nav ${menuOpen ? "is-open" : ""}`} aria-label="Main navigation">
          <a href="#product" onClick={(event) => { event.preventDefault(); goTo("product"); }}>PRODUCT</a>
          <a href="#demo" onClick={(event) => { event.preventDefault(); goTo("demo"); }}>DEMO</a>
          <a href="#use-cases" onClick={(event) => { event.preventDefault(); goTo("use-cases"); }}>USE CASES</a>
          <button className="editorial-mobile-workspace" onClick={onOpenWorkspace}>OPEN VIZU <ArrowUpRight size={14} /></button>
        </nav>
        <div className="header-actions">
          <button className="editorial-cta header-cta" onClick={onOpenWorkspace}>OPEN VIZU <ArrowUpRight size={14} /></button>
          <button className="editorial-menu-button" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} aria-controls="editorial-nav" onClick={() => setMenuOpen((open) => !open)}>{menuOpen ? <X size={18} /> : <Menu size={18} />}</button>
        </div>
      </header>

      <main id="top" tabIndex={-1}>
        <section className="editorial-hero" aria-labelledby="hero-title">
          <div className="hero-content">
            <div className="hero-badge"><span className="pulse-dot" /> VISUAL TASKS · VERIFIED ANSWERS</div>
            <h1 id="hero-title">SEE THE CHART.<br />TEST THE <em>ANSWER.</em></h1>
            <p className="hero-intro">Create visual tasks. Check every answer against the data.</p>
            <div className="hero-actions">
              <button className="editorial-cta hero-cta" onClick={onOpenWorkspace}>OPEN VIZU <ArrowRight size={15} /></button>
              <button className="text-link" onClick={() => goTo("demo")}>VIEW DEMO <span>↓</span></button>
            </div>
            <div className="hero-footnote"><span>CREATE</span><span>VERIFY</span><span>COMPARE ↓</span></div>
          </div>
          <div className="hero-side-note" aria-hidden="true"><span>CREATE</span><span>·</span><span>VERIFY</span><span>·</span><span>COMPARE</span></div>
        </section>

        <section className="editorial-stats" id="product" aria-label="Vizu capabilities">
          <article className="stat-cell"><div className="stat-icon"><BarChart3 size={20} strokeWidth={1.4} /></div><div className="stat-value">Create</div><div className="stat-label">VISUAL TASKS</div><p>Charts with clear questions.</p></article>
          <article className="stat-cell"><div className="stat-icon"><Boxes size={20} strokeWidth={1.4} /></div><div className="stat-value">Verify</div><div className="stat-label">ANSWER QUALITY</div><p>Reference answers from data.</p></article>
          <article className="stat-cell"><div className="stat-icon"><Database size={20} strokeWidth={1.4} /></div><div className="stat-value">Compare</div><div className="stat-label">MODEL RESULTS</div><p>See strengths and gaps.</p></article>
        </section>

        <section className="demo-section editorial-section" id="demo" aria-labelledby="demo-title">
          <div className="section-overline"><span>PRODUCT PREVIEW</span><span>SAMPLE DATA</span></div>
          <div className="workflow-heading"><h2 id="demo-title">Questions from<br /><em>your charts.</em></h2><p>See a sample task in Vizu.</p></div>
          <div className="demo-product-card">
            <div className="demo-chart-card">
              <div className="preview-topline"><span>WEEKLY ORDERS</span><span>SAMPLE DATA</span></div>
              <div className="preview-image-wrap">
                <svg className="sample-operations-chart" viewBox="0 0 720 260" role="img" aria-label="Sample chart: weekly orders for four regions, with East highest at 740">
                  <g className="chart-grid"><path d="M74 40H680M74 92H680M74 144H680M74 196H680" /></g>
                  <g className="chart-axis-labels"><text x="30" y="44">800</text><text x="30" y="96">600</text><text x="30" y="148">400</text><text x="30" y="200">200</text><text x="74" y="238">NORTH</text><text x="226" y="238">SOUTH</text><text x="378" y="238">EAST</text><text x="530" y="238">WEST</text></g>
                  <g className="chart-bars"><rect x="100" y="83" width="82" height="113" /><rect x="252" y="119" width="82" height="77" /><rect x="404" y="57" width="82" height="139" /><rect x="556" y="102" width="82" height="94" /></g>
                  <g className="chart-values"><text x="141" y="72">640</text><text x="293" y="108">490</text><text x="445" y="46">740</text><text x="597" y="91">560</text></g>
                </svg>
              </div>
              <div className="demo-chart-footer"><span>REGION</span><span>ORDERS</span><b>4 CATEGORIES</b></div>
            </div>
            <aside className="demo-task-card"><span className="demo-task-label">SAMPLE QUESTION</span><h3>Which region had the most orders?</h3><div className="demo-task-rule" /><span className="demo-task-label">TASK TYPE</span><b>Read the chart</b><div className="demo-sample-tag">DEMO DATA · NOT A LIVE RESULT</div><button className="editorial-cta" onClick={onOpenWorkspace}>CREATE YOUR OWN <ArrowRight size={14} /></button></aside>
          </div>
        </section>

        <section className="use-case-section editorial-section" id="use-cases">
          <div className="section-overline"><span>WHERE IT FITS</span><span>04 — 04</span></div>
          <div className="workflow-heading use-case-heading"><h2>Made for<br /><em>real work.</em></h2><p>Explore questions for everyday operations charts.</p></div>
          <div className="use-tabs" role="tablist" aria-label="Operations chart use cases">
            {useCases.map((item, index) => <button key={item.id} id={`use-tab-${item.id}`} className={activeUseCase === item.id ? "active" : ""} role="tab" aria-selected={activeUseCase === item.id} aria-controls="use-case-panel" tabIndex={activeUseCase === item.id ? 0 : -1} onClick={() => setActiveUseCase(item.id)} onKeyDown={(event) => {
              if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
              event.preventDefault();
              const next = useCases[(index + (event.key === "ArrowRight" ? 1 : useCases.length - 1)) % useCases.length];
              setActiveUseCase(next.id);
              document.getElementById(`use-tab-${next.id}`)?.focus();
            }}>{item.title.toUpperCase()}</button>)}
          </div>
          <div className="use-case-card" id="use-case-panel" role="tabpanel" aria-labelledby={`use-tab-${currentUseCase.id}`}>
            <div className="ghost-icon" aria-hidden="true">{currentUseCase.title.slice(0, 1)}</div>
            <div className="case-topline"><span>{currentUseCase.title.toUpperCase()} / OPERATIONS</span><span>USE CASE</span></div>
            <div className="case-main"><div><div className="case-kicker">{currentUseCase.metric}</div><h3>{currentUseCase.title}<br /><em>at a glance.</em></h3><p>{currentUseCase.copy}</p></div><button className="case-action" onClick={onOpenWorkspace}>CREATE TASK <ArrowUpRight size={15} /></button></div>
            <div className="case-benefits">{currentUseCase.benefits.map((benefit, index) => <div key={benefit}><span>0{index + 1}</span><b>{benefit}</b></div>)}</div>
          </div>
        </section>

        <section className="access-section editorial-section" id="access">
          <div className="access-copy"><span className="section-overline-label">MODEL ACCESS</span><h2>Bring your<br /><em>models.</em></h2><p>Providers are configured on the server, not in this UI. Settings shows what is available, and you review usage before each evaluation.</p><button className="editorial-cta" onClick={onOpenSettings}>VIEW MODEL STATUS <ArrowRight size={15} /></button></div>
          <div className="access-panel"><div className="access-panel-top"><span><LockKeyhole size={15} /> EVALUATION CONTROLS</span><span className="access-chip"><i /> SETUP REQUIRED</span></div><div className="access-rule" /><div className="access-row"><span>MODEL CALLS</span><b>APPROVAL REQUIRED</b></div><div className="access-row"><span>REFERENCE ANSWERS</span><b>NOT SENT TO MODELS</b></div><div className="access-row"><span>USAGE LIMITS</span><b>SET PER RUN</b></div><p>Model access stays off until a provider is configured in the server environment.</p></div>
        </section>
      </main>

      <footer className="editorial-footer"><a className="editorial-brand" href="#top" onClick={(event) => { event.preventDefault(); goTo("top"); }}><span className="vizu-logo-icon"><Layers3 size={15} strokeWidth={2} /></span><span>VIZU</span></a><span>VISUAL EVALUATION</span><button onClick={onOpenWorkspace}>OPEN VIZU <ArrowUpRight size={13} /></button></footer>
      <div className="sr-only" aria-live="polite">{apiStatus === "online" ? "Vizu service connected" : apiStatus === "offline" ? "Vizu service unavailable" : "Connecting to Vizu"}</div>
    </div>
  );
}
