import { useEffect, useRef, useState } from "react";
import {
  ArrowRight, ArrowUpRight, BarChart3, Boxes, Check, Database,
  LockKeyhole, Menu, X,
} from "lucide-react";
import "./landing.css";

type LandingPageProps = {
  apiStatus: "checking" | "online" | "offline";
  onOpenWorkspace: () => void;
  onOpenSettings: () => void;
};

const workflow = [
  { title: "Choose your data", body: "Use structured data and repeatable settings." },
  { title: "Build a clear task", body: "Create a chart and a question grounded in what it shows." },
  { title: "Verify every answer", body: "Score responses against the source data." },
];

const useCases = [
  { id: "demand", title: "Demand", metric: "Orders", copy: "Compare demand across regions and time periods.", benefits: ["Peak values", "Period changes", "Trend reading"] },
  { id: "inventory", title: "Inventory", metric: "Stock", copy: "Read stock levels and identify gaps in a dashboard.", benefits: ["Highest levels", "Stock gaps", "Clear evidence"] },
  { id: "service", title: "Service", metric: "Tickets", copy: "Read service trends and measure change over time.", benefits: ["Ticket volume", "Net change", "Trend reading"] },
];

export default function LandingPage({ apiStatus, onOpenWorkspace, onOpenSettings }: LandingPageProps) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [activeUseCase, setActiveUseCase] = useState("demand");
  const revealRef = useRef<HTMLElement>(null);
  const currentUseCase = useCases.find((item) => item.id === activeUseCase) ?? useCases[0];
  const revealWords = "Clear charts. Focused questions. Answers checked against the data.".split(" ");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const root = revealRef.current;
    if (!root || !("IntersectionObserver" in window)) {
      root?.querySelectorAll(".reading-word").forEach((word) => word.classList.add("is-read"));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) entry.target.classList.add("is-read");
    }, { rootMargin: "-12% 0px -18% 0px", threshold: 0.15 });
    root.querySelectorAll(".reading-word").forEach((word) => observer.observe(word));
    return () => observer.disconnect();
  }, []);

  function goTo(id: string) {
    setMenuOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }

  return (
    <div className="editorial-site">
      <div className="editorial-guides" aria-hidden="true"><span /><span /><span /></div>
      <header className={`editorial-header ${scrolled ? "is-scrolled" : ""}`}>
        <a className="editorial-brand" href="#top" aria-label="Vizu home" onClick={(event) => { event.preventDefault(); goTo("top"); }}>
          <span className="brand-bars"><i /><i /></span><span>VIZU</span>
        </a>
        <nav className={`editorial-nav ${menuOpen ? "is-open" : ""}`} aria-label="Main navigation">
          <a href="#product" onClick={(event) => { event.preventDefault(); goTo("product"); }}>PRODUCT</a>
          <a href="#workflow" onClick={(event) => { event.preventDefault(); goTo("workflow"); }}>WORKFLOW</a>
          <a href="#use-cases" onClick={(event) => { event.preventDefault(); goTo("use-cases"); }}>USE CASES</a>
          <button className="editorial-mobile-workspace" onClick={onOpenWorkspace}>OPEN VIZU <ArrowUpRight size={14} /></button>
        </nav>
        <div className="header-actions">
          <button className="editorial-cta header-cta" onClick={onOpenWorkspace}>OPEN VIZU <ArrowUpRight size={14} /></button>
          <button className="editorial-menu-button" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>{menuOpen ? <X size={18} /> : <Menu size={18} />}</button>
        </div>
      </header>

      <main id="top">
        <section className="editorial-hero" aria-labelledby="hero-title">
          <div className="hero-content">
            <div className="hero-badge"><span className="pulse-dot" /> VISUAL TASKS · VERIFIED ANSWERS</div>
            <h1 id="hero-title">SEE THE CHART.<br />TEST THE <em>ANSWER.</em></h1>
            <p className="hero-intro">Create visual tasks. Check every answer against the data.</p>
            <div className="hero-actions">
              <button className="editorial-cta hero-cta" onClick={onOpenWorkspace}>OPEN VIZU <ArrowRight size={15} /></button>
              <button className="text-link" onClick={() => goTo("product")}>HOW IT WORKS <span>↓</span></button>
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

        <section className="reading-section editorial-section" ref={revealRef} aria-label="Why independent verification matters">
          <div className="section-overline"><span>THE PRINCIPLE</span><span>01 — 03</span></div>
          <p className="reading-copy" aria-label={revealWords.join(" ")}>
            {revealWords.map((word, index) => <span className="reading-word" key={`${word}-${index}`} aria-hidden="true">{word}{index < revealWords.length - 1 ? " " : ""}</span>)}
          </p>
          <div className="reading-caption"><span>INDEPENDENT SCORING</span><span>GROUNDED IN SOURCE DATA</span></div>
        </section>

        <section className="workflow-section editorial-section" id="workflow">
          <div className="section-overline"><span>THE METHOD</span><span>02 — 03</span></div>
          <div className="workflow-heading"><h2>From data<br />to <em>insight.</em></h2><p>One clear path from chart to score.</p></div>
          <div className="workflow-grid">
            <div className="workflow-steps" role="tablist" aria-label="Task generation workflow">
              {workflow.map((step, index) => <button className={`workflow-step ${activeStep === index ? "is-active" : ""}`} key={step.title} role="tab" aria-selected={activeStep === index} onClick={() => setActiveStep(index)}>
                <span className="step-number">0{index + 1}</span><span className="step-copy"><b>{step.title}</b>{activeStep === index && <span>{step.body}</span>}</span><ArrowUpRight size={15} className="step-arrow" />
              </button>)}
            </div>
            <div className="workflow-preview" role="tabpanel" aria-label={workflow[activeStep].title}>
              <div className="preview-topline"><span><i className="pulse-dot" /> TASK PREVIEW</span><span>BAR CHART</span></div>
              <div className="preview-image-wrap">
                <svg className="sample-operations-chart" viewBox="0 0 720 260" role="img" aria-label="Illustrative weekly order volume bar chart for four regions">
                  <g className="chart-grid"><path d="M74 40H680M74 92H680M74 144H680M74 196H680" /></g>
                  <g className="chart-axis-labels"><text x="30" y="44">800</text><text x="30" y="96">600</text><text x="30" y="148">400</text><text x="30" y="200">200</text><text x="74" y="238">NORTH</text><text x="226" y="238">SOUTH</text><text x="378" y="238">EAST</text><text x="530" y="238">WEST</text></g>
                  <g className="chart-bars"><rect x="100" y="83" width="82" height="113" /><rect x="252" y="119" width="82" height="77" /><rect x="404" y="57" width="82" height="139" /><rect x="556" y="102" width="82" height="94" /></g>
                  <g className="chart-values"><text x="141" y="72">640</text><text x="293" y="108">490</text><text x="445" y="46">740</text><text x="597" y="91">560</text></g>
                </svg>
              </div>
              <div className="preview-question"><span>CHART QUESTION</span><p>Which category has the highest value?</p></div>
              <div className="scan-status"><div><span>INDEPENDENT CHECKS</span><span>{["SOURCE READY", "IMAGE CHECK", "ANSWER KEY"][activeStep]}</span></div><div className="scan-track" role="progressbar" aria-label="Pipeline step preview" aria-valuemin={0} aria-valuemax={100} aria-valuenow={(activeStep + 1) * 33}><span key={activeStep} /></div><div className="scan-steps"><span className={activeStep >= 0 ? "done" : ""}><Check size={11} />SOURCE</span><span className={activeStep >= 1 ? "done" : ""}><Check size={11} />IMAGE</span><span className={activeStep >= 2 ? "done" : ""}><Check size={11} />ORACLE</span></div></div>
            </div>
          </div>
        </section>

        <section className="use-case-section editorial-section" id="use-cases">
          <div className="section-overline"><span>WHERE IT FITS</span><span>03 — 03</span></div>
          <div className="workflow-heading use-case-heading"><h2>Made for<br /><em>real work.</em></h2><p>Explore questions for everyday operations charts.</p></div>
          <div className="use-tabs" role="tablist" aria-label="Operations chart use cases">
            {useCases.map((item) => <button key={item.id} className={activeUseCase === item.id ? "active" : ""} role="tab" aria-selected={activeUseCase === item.id} onClick={() => setActiveUseCase(item.id)}>{item.title.toUpperCase()}</button>)}
          </div>
          <div className="use-case-card" role="tabpanel" aria-label={`${currentUseCase.title} chart tasks`}>
            <div className="ghost-icon" aria-hidden="true">{currentUseCase.title.slice(0, 1)}</div>
            <div className="case-topline"><span>{currentUseCase.title.toUpperCase()} / OPERATIONS</span><span>USE CASE</span></div>
            <div className="case-main"><div><div className="case-kicker">{currentUseCase.metric}</div><h3>{currentUseCase.title}<br /><em>at a glance.</em></h3><p>{currentUseCase.copy}</p></div><button className="case-action" onClick={onOpenWorkspace}>CREATE TASK <ArrowUpRight size={15} /></button></div>
            <div className="case-benefits">{currentUseCase.benefits.map((benefit, index) => <div key={benefit}><span>0{index + 1}</span><b>{benefit}</b></div>)}</div>
          </div>
        </section>

        <section className="access-section editorial-section" id="access">
          <div className="access-copy"><span className="section-overline-label">MODEL ACCESS</span><h2>Bring your<br /><em>models.</em></h2><p>Connect a provider in Settings. Review usage before each evaluation.</p><button className="editorial-cta" onClick={onOpenSettings}>MODEL SETTINGS <ArrowRight size={15} /></button></div>
          <div className="access-panel"><div className="access-panel-top"><span><LockKeyhole size={15} /> EVALUATION CONTROLS</span><span className="access-chip"><i /> SETUP REQUIRED</span></div><div className="access-rule" /><div className="access-row"><span>MODEL CALLS</span><b>APPROVAL REQUIRED</b></div><div className="access-row"><span>REFERENCE ANSWERS</span><b>KEPT PRIVATE</b></div><div className="access-row"><span>USAGE LIMITS</span><b>SET PER RUN</b></div><p>Model access stays off until a provider is configured.</p></div>
        </section>
      </main>

      <footer className="editorial-footer"><a className="editorial-brand" href="#top" onClick={(event) => { event.preventDefault(); goTo("top"); }}><span className="brand-bars"><i /><i /></span><span>VIZU</span></a><span>VISUAL EVALUATION</span><button onClick={onOpenWorkspace}>OPEN VIZU <ArrowUpRight size={13} /></button></footer>
      <div className="sr-only" aria-live="polite">{apiStatus === "online" ? "Vizu service connected" : apiStatus === "offline" ? "Vizu service unavailable" : "Connecting to Vizu"}</div>
    </div>
  );
}
