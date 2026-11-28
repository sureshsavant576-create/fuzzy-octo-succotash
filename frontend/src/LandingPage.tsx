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
  { title: "Choose a visual family", body: "Start from a pinned Click source or structured operations data. Fix the seed when you need the same chart again." },
  { title: "Generate visible evidence", body: "Render a labeled chart, write a question about what it shows, and reject tasks with ambiguous or unreadable answers." },
  { title: "Verify outside the model", body: "Keep answer keys in private verifier data. Score structured responses with the same deterministic rule across models." },
];

const useCases = [
  { id: "demand", title: "Demand", metric: "Weekly orders", copy: "Compare demand across regions and periods before planning staffing or replenishment.", benefits: ["Highest-value questions", "Seeded chart generation", "Visible category labels"] },
  { id: "inventory", title: "Inventory", metric: "Available units", copy: "Check whether a model can read stock levels and calculate gaps from a visual dashboard.", benefits: ["Largest-gap questions", "Readable exact values", "Independent answer keys"] },
  { id: "service", title: "Service", metric: "Ticket trends", copy: "Test whether a model can read a service chart and report the net change over time.", benefits: ["Trend questions", "Endpoint evidence", "Reproducible samples"] },
];

export default function LandingPage({ apiStatus, onOpenWorkspace, onOpenSettings }: LandingPageProps) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [activeUseCase, setActiveUseCase] = useState("demand");
  const revealRef = useRef<HTMLElement>(null);
  const currentUseCase = useCases.find((item) => item.id === activeUseCase) ?? useCases[0];
  const revealWords = "A trustworthy visual benchmark starts with an image that shows enough evidence and an answer that does not depend on the model being tested.".split(" ");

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
          <a href="#product" onClick={(event) => { event.preventDefault(); goTo("product"); }}>THE PRODUCT</a>
          <a href="#workflow" onClick={(event) => { event.preventDefault(); goTo("workflow"); }}>WORKFLOW</a>
          <a href="#use-cases" onClick={(event) => { event.preventDefault(); goTo("use-cases"); }}>USE CASES</a>
          <button className="editorial-mobile-workspace" onClick={onOpenWorkspace}>OPEN WORKSPACE <ArrowUpRight size={14} /></button>
        </nav>
        <div className="header-actions">
          <span className="service-mark"><i className={apiStatus === "online" ? "online" : apiStatus === "offline" ? "offline" : ""} />{apiStatus === "online" ? "LOCAL API READY" : apiStatus === "offline" ? "API OFFLINE" : "CHECKING API"}</span>
          <button className="editorial-cta header-cta" onClick={onOpenWorkspace}>OPEN WORKSPACE <ArrowUpRight size={14} /></button>
          <button className="editorial-menu-button" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>{menuOpen ? <X size={18} /> : <Menu size={18} />}</button>
        </div>
      </header>

      <main id="top">
        <section className="editorial-hero" aria-labelledby="hero-title">
          <div className="hero-content">
            <div className="hero-badge"><span className="pulse-dot" /> LOCAL-FIRST · VISUAL TASK PIPELINE</div>
            <h1 id="hero-title">QUESTIONS<br />FROM THE <em>IMAGE.</em><br />ANSWERS FROM<br />THE DATA.</h1>
            <p className="hero-intro">Generate reproducible charts, ask questions grounded in visible evidence, and verify every answer independently of the model.</p>
            <div className="hero-actions">
              <button className="editorial-cta hero-cta" onClick={onOpenWorkspace}>EXPLORE THE WORKSPACE <ArrowRight size={15} /></button>
              <button className="text-link" onClick={() => goTo("product")}>HOW IT WORKS <span>↓</span></button>
            </div>
            <div className="hero-footnote"><span>01 / 04</span><span>BUILT FOR VISUAL EVALUATION</span><span>SCROLL TO EXPLORE ↓</span></div>
          </div>
          <div className="hero-side-note" aria-hidden="true"><span>GENERATE</span><span>·</span><span>VERIFY</span><span>·</span><span>EVALUATE</span></div>
        </section>

        <section className="editorial-stats" id="product" aria-label="Project facts">
          <article className="stat-cell"><div className="stat-icon"><BarChart3 size={20} strokeWidth={1.4} /></div><div className="stat-value">03</div><div className="stat-label">QUESTION TYPES</div><p>Maximum · difference · trend</p></article>
          <article className="stat-cell"><div className="stat-icon"><Boxes size={20} strokeWidth={1.4} /></div><div className="stat-value">04</div><div className="stat-label">SAMPLE TASKS</div><p>Generated locally from fixed seeds</p></article>
          <article className="stat-cell"><div className="stat-icon"><Database size={20} strokeWidth={1.4} /></div><div className="stat-value">01</div><div className="stat-label">PINNED SOURCE</div><p>Click 8.5.1 · exact commit recorded</p></article>
        </section>

        <section className="reading-section editorial-section" ref={revealRef} aria-label="Why independent verification matters">
          <div className="section-overline"><span>THE PRINCIPLE</span><span>01 — 03</span></div>
          <p className="reading-copy" aria-label={revealWords.join(" ")}>
            {revealWords.map((word, index) => <span className="reading-word" key={`${word}-${index}`} aria-hidden="true">{word}{index < revealWords.length - 1 ? " " : ""}</span>)}
          </p>
          <div className="reading-caption"><span>INDEPENDENT ANSWERS</span><span>SCORING THAT DOES NOT ASK THE MODEL IF IT IS RIGHT</span></div>
        </section>

        <section className="workflow-section editorial-section" id="workflow">
          <div className="section-overline"><span>THE METHOD</span><span>02 — 03</span></div>
          <div className="workflow-heading"><h2>From source<br />to <em>signal.</em></h2><p>A small, inspectable pipeline keeps image evidence, question text, and oracle data traceable.</p></div>
          <div className="workflow-grid">
            <div className="workflow-steps" role="tablist" aria-label="Task generation workflow">
              {workflow.map((step, index) => <button className={`workflow-step ${activeStep === index ? "is-active" : ""}`} key={step.title} role="tab" aria-selected={activeStep === index} onClick={() => setActiveStep(index)}>
                <span className="step-number">0{index + 1}</span><span className="step-copy"><b>{step.title}</b>{activeStep === index && <span>{step.body}</span>}</span><ArrowUpRight size={15} className="step-arrow" />
              </button>)}
            </div>
            <div className="workflow-preview" role="tabpanel" aria-label={workflow[activeStep].title}>
              <div className="preview-topline"><span><i className="pulse-dot" /> TASK PIPELINE</span><span>SEED 0918</span></div>
              <div className="preview-image-wrap"><img src="/sample-click-chart.png" alt="Sample Click module chart with labels and values visible" /></div>
              <div className="preview-question"><span>VISIBLE-EVIDENCE QUESTION</span><p>Which module has the most non-empty, non-comment source lines?</p></div>
              <div className="scan-status"><div><span>INDEPENDENT CHECKS</span><span>{["SOURCE READY", "IMAGE CHECK", "ANSWER KEY"][activeStep]}</span></div><div className="scan-track" role="progressbar" aria-label="Pipeline step preview" aria-valuemin={0} aria-valuemax={100} aria-valuenow={(activeStep + 1) * 33}><span key={activeStep} /></div><div className="scan-steps"><span className={activeStep >= 0 ? "done" : ""}><Check size={11} />SOURCE</span><span className={activeStep >= 1 ? "done" : ""}><Check size={11} />IMAGE</span><span className={activeStep >= 2 ? "done" : ""}><Check size={11} />ORACLE</span></div></div>
            </div>
          </div>
        </section>

        <section className="use-case-section editorial-section" id="use-cases">
          <div className="section-overline"><span>WHERE IT FITS</span><span>03 — 03</span></div>
          <div className="workflow-heading use-case-heading"><h2>Visual questions<br />with <em>purpose.</em></h2><p>Start with operations charts: their structured data makes reference answers deterministic and easy to audit.</p></div>
          <div className="use-tabs" role="tablist" aria-label="Operations chart use cases">
            {useCases.map((item) => <button key={item.id} className={activeUseCase === item.id ? "active" : ""} role="tab" aria-selected={activeUseCase === item.id} onClick={() => setActiveUseCase(item.id)}>{item.title.toUpperCase()}</button>)}
          </div>
          <div className="use-case-card" role="tabpanel" aria-label={`${currentUseCase.title} chart tasks`}>
            <div className="ghost-icon" aria-hidden="true">{currentUseCase.title.slice(0, 1)}</div>
            <div className="case-topline"><span>OPERATIONS DASHBOARDS / {currentUseCase.title.toUpperCase()}</span><span>VISUAL TASK FAMILY</span></div>
            <div className="case-main"><div><div className="case-kicker">{currentUseCase.metric}</div><h3>{currentUseCase.title} decisions<br />start with <em>clear evidence.</em></h3><p>{currentUseCase.copy}</p></div><button className="case-action" onClick={onOpenWorkspace}>BUILD A TASK <ArrowUpRight size={15} /></button></div>
            <div className="case-benefits">{currentUseCase.benefits.map((benefit, index) => <div key={benefit}><span>0{index + 1}</span><b>{benefit}</b></div>)}</div>
          </div>
        </section>

        <section className="access-section editorial-section" id="access">
          <div className="access-copy"><span className="section-overline-label">MODEL ACCESS</span><h2>Request<br /><em>access.</em></h2><p>Vizu runs locally. Live model evaluation stays disabled until an approved vision model and usage limit are configured server-side.</p><button className="editorial-cta" onClick={onOpenSettings}>OPEN MODEL SETTINGS <ArrowRight size={15} /></button></div>
          <div className="access-panel"><div className="access-panel-top"><span><LockKeyhole size={15} /> ACCESS STATUS</span><span className="access-chip"><i /> NOT CONFIGURED</span></div><div className="access-rule" /><div className="access-row"><span>PROVIDER REQUESTS</span><b>OFF BY DEFAULT</b></div><div className="access-row"><span>REFERENCE ANSWERS</span><b>SERVER-SIDE ONLY</b></div><div className="access-row"><span>PERSONAL SPEND</span><b>DISABLED</b></div><p>There is no online request form; credentials stay in local server configuration.</p></div>
        </section>
      </main>

      <footer className="editorial-footer"><a className="editorial-brand" href="#top" onClick={(event) => { event.preventDefault(); goTo("top"); }}><span className="brand-bars"><i /><i /></span><span>VIZU</span></a><span>VISUAL TASK FACTORY · LOCAL-FIRST BY DESIGN</span><button onClick={onOpenWorkspace}>ENTER WORKSPACE <ArrowUpRight size={13} /></button></footer>
      <div className="sr-only" aria-live="polite">{apiStatus === "online" ? "Local API connected" : apiStatus === "offline" ? "Local API unavailable" : "Checking local API"}</div>
    </div>
  );
}
