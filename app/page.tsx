"use client";

import { useEffect, useMemo, useState } from "react";

type Stage = "Idea" | "Modeling" | "Test Printing" | "Published";
type Build = { id: number; name: string; reason: string; stage: Stage };
type Idea = { name: string; category: string; score: number; reason: string; effort: string };

const stages: Stage[] = ["Idea", "Modeling", "Test Printing", "Published"];
const starterIdeas: Idea[] = [
  { name: "Modular desk cable clips", category: "Desk setup", score: 88, reason: "A small everyday problem with room for size and layout variations.", effort: "Easy" },
  { name: "Custom-fit drawer dividers", category: "Home organization", score: 85, reason: "Useful, customizable, and easy to adapt to different spaces.", effort: "Easy" },
  { name: "Print-in-place mechanical fidget", category: "Fidgets", score: 82, reason: "A satisfying demonstration can make the design easy to understand.", effort: "Medium" },
  { name: "Stackable paint-bottle rack", category: "Workshop", score: 80, reason: "A practical storage solution with a clear audience.", effort: "Medium" },
  { name: "Travel game-piece organizer", category: "Games", score: 77, reason: "Combines portability with a simple organization benefit.", effort: "Medium" },
  { name: "Snap-together plant labels", category: "Garden", score: 74, reason: "A simple idea that could stand out through a clever attachment system.", effort: "Easy" },
];

const initialQueue: Build[] = [
  { id: 1, name: "Mini desk organizer", reason: "Starter project", stage: "Modeling" },
  { id: 2, name: "Print-in-place puzzle fidget", reason: "Starter project", stage: "Idea" },
];

export default function Home() {
  const [tab, setTab] = useState("Radar");
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [queue, setQueue] = useState<Build[]>(initialQueue);
  const [ready, setReady] = useState(false);
  const [idea, setIdea] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");

  useEffect(() => {
    const savedTheme = window.localStorage.getItem("mw-theme");
    if (savedTheme === "light" || savedTheme === "dark") setTheme(savedTheme);
    try {
      const savedQueue = window.localStorage.getItem("mw-build-queue");
      if (savedQueue) setQueue(JSON.parse(savedQueue) as Build[]);
    } catch { /* Keep the starter queue if saved data cannot be read. */ }
    setReady(true);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem("mw-theme", theme);
  }, [theme]);

  useEffect(() => {
    if (ready) window.localStorage.setItem("mw-build-queue", JSON.stringify(queue));
  }, [queue, ready]);

  const categories = useMemo(() => ["All", ...Array.from(new Set(starterIdeas.map((x) => x.category)))], []);
  const filteredIdeas = useMemo(() => starterIdeas.filter((item) =>
    (category === "All" || item.category === category) &&
    (item.name + " " + item.reason + " " + item.category).toLowerCase().includes(search.toLowerCase())
  ), [category, search]);
  const counts = useMemo(() => stages.map((stage) => ({
    stage, count: queue.filter((item) => item.stage === stage).length,
  })), [queue]);
  const published = queue.filter((x) => x.stage === "Published").length;

  function addIdea(name: string, reason = "Added manually") {
    const clean = name.trim();
    if (!clean) return;
    setQueue((current) => [{ id: Date.now(), name: clean, reason, stage: "Idea" }, ...current]);
    setIdea("");
    setMessage("Saved to your build queue. Your queue stays saved on this device.");
    setFeedback("");
  }

  async function gradeIdea() {
    if (!idea.trim()) return;
    setBusy(true);
    setFeedback("");
    setMessage("Reviewing printability, usefulness, audience, and ways to make it distinctive…");
    try {
      const response = await fetch("/api/grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idea: idea.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The review could not be completed.");
      setFeedback(data.feedback);
      setMessage("Your AI review is ready.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The AI review could not be completed. Check your OpenAI setup and try again.");
    } finally {
      setBusy(false);
    }
  }

  function moveItem(id: number, direction: 1 | -1) {
    setQueue((current) => current.map((item) => {
      if (item.id !== id) return item;
      const index = stages.indexOf(item.stage);
      return { ...item, stage: stages[Math.max(0, Math.min(stages.length - 1, index + direction))] };
    }));
  }

  function removeItem(id: number) {
    setQueue((current) => current.filter((item) => item.id !== id));
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={(e) => { e.preventDefault(); setTab("Radar"); }}>
          <span className="brand-mark">M</span>
          <span><strong>MAKERWORLD</strong><small>RADAR STUDIO</small></span>
        </a>
        <div className="topbar-actions">
          <span className="status-pill"><i /> Workspace ready</span>
          <button className="theme-toggle" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}>
            <span aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span><span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
          </button>
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> YOUR 3D PRINTING WORKSPACE</div>
          <h1>Find the next idea<br /><span>worth making.</span></h1>
          <p>Explore product opportunities, pressure-test your concepts with AI, and move your best designs from idea to published.</p>
          <div className="hero-actions">
            <button className="button button-primary" onClick={() => setTab("AI Idea Grader")}>Evaluate an idea <span>↗</span></button>
            <button className="button button-secondary" onClick={() => setTab("Build Queue")}>Open build queue</button>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="orbit orbit-one" /><div className="orbit orbit-two" />
          <div className="hero-core"><span>MW</span><small>IDEA<br />ENGINE</small></div>
          <span className="orbit-dot dot-one" /><span className="orbit-dot dot-two" /><span className="orbit-dot dot-three" />
          <div className="art-caption">THINK IT. DESIGN IT. PRINT IT.</div>
        </div>
      </section>

      <nav className="main-nav" aria-label="Main navigation">
        {[["Radar", "⌕"], ["AI Idea Grader", "✳"], ["Build Queue", "▤"]].map(([item, symbol]) => (
          <button key={item} onClick={() => setTab(item)} className={tab === item ? "nav-item active" : "nav-item"}>
            <span className="nav-symbol">{symbol}</span>{item}
            {item === "Build Queue" && <span className="nav-count">{queue.length}</span>}
          </button>
        ))}
      </nav>

      {tab === "Radar" && <>
        <section className="stats-grid">
          <Stat label="Ideas to explore" value={String(starterIdeas.length).padStart(2, "0")} detail="Curated starter concepts" />
          <Stat label="In your pipeline" value={String(queue.length).padStart(2, "0")} detail="Projects you're tracking" />
          <Stat label="Published designs" value={String(published).padStart(2, "0")} detail="Completed in your queue" />
          <Stat label="Trend connection" value="Not linked" detail="Live MakerWorld data unavailable" />
        </section>

        <section className="section-block">
          <div className="section-heading">
            <div><div className="eyebrow">DISCOVER</div><h2>Opportunity radar</h2><p>Starter concepts to explore. Use the AI grader to pressure-test an idea before you commit time to it.</p></div>
            <span className="demo-tag"><span /> SAMPLE IDEAS</span>
          </div>
          <div className="filter-row">
            <label className="search-box"><span>⌕</span><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search ideas, categories…" /></label>
            <select className="category-select" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
              {categories.map((item) => <option key={item}>{item}</option>)}
            </select>
          </div>
          <div className="idea-grid">
            {filteredIdeas.map((item) => <article className="idea-card" key={item.name}>
              <div className="idea-card-top"><span className="category-label">{item.category}</span><span className="effort-tag">{item.effort} build</span></div>
              <h3>{item.name}</h3><p>{item.reason}</p>
              <div className="idea-card-bottom"><span className="score-label">EDITORIAL PROMPT <b>{item.score}</b></span><button onClick={() => { addIdea(item.name, "Saved from starter ideas"); setTab("Build Queue"); }} className="text-action">Add to queue <span>＋</span></button></div>
            </article>)}
            {filteredIdeas.length === 0 && <div className="empty-state">No ideas match that search. Try another keyword or choose All categories.</div>}
          </div>
          <p className="disclaimer">These are illustrative starter ideas, not live MakerWorld trends or verified popularity scores. The number is an editorial exploration prompt, not a prediction.</p>
        </section>
      </>}

      {tab === "AI Idea Grader" && <section className="section-block grader-layout">
        <div className="grader-intro"><div className="eyebrow">THINK BEFORE YOU PRINT</div><h2>Give your idea<br /><span>a reality check.</span></h2><p>Describe your 3D-printable concept. The AI will consider who needs it, whether it is practical to print, what makes it different, and how to improve it.</p>
          <div className="criteria-list"><span>01 <b>Usefulness</b><small>Does it solve a real problem?</small></span><span>02 <b>Printability</b><small>Is it practical to make on an FDM printer?</small></span><span>03 <b>Originality</b><small>What could make it stand out?</small></span></div>
        </div>
        <div className="grader-panel">
          <label className="field-label" htmlFor="idea-input">DESCRIBE YOUR DESIGN</label>
          <textarea id="idea-input" value={idea} onChange={(e) => setIdea(e.target.value)} maxLength={1200} placeholder="Example: A compact, print-in-place fidget with interlocking moving parts, designed to print without supports…" />
          <div className="field-meta"><span>Be specific about how it works and who it's for.</span><span>{idea.length}/1200</span></div>
          <div className="grader-actions"><button className="button button-primary" disabled={busy || !idea.trim()} onClick={gradeIdea}>{busy ? "Reviewing…" : "✳  Review with AI"}</button><button className="button button-secondary" disabled={!idea.trim()} onClick={() => addIdea(idea)}>Save idea</button></div>
          {message && <div className="feedback-status" aria-live="polite">{message}</div>}
          {feedback && <div className="feedback-result"><div className="result-heading"><span>✳</span><b>YOUR IDEA REVIEW</b></div><p>{feedback}</p></div>}
          <p className="privacy-note">AI feedback is guidance, not proof of demand. It does not use live MakerWorld sales or trend data.</p>
        </div>
      </section>}

      {tab === "Build Queue" && <section className="section-block">
        <div className="section-heading"><div><div className="eyebrow">MAKE PROGRESS</div><h2>Your build pipeline</h2><p>Keep every project moving. Your queue is saved in this browser on this device.</p></div><span className="pipeline-total">{queue.length} PROJECT{queue.length === 1 ? "" : "S"}</span></div>
        <form onSubmit={(e) => { e.preventDefault(); addIdea(idea); }} className="add-form"><input value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="Give your next project a name…" aria-label="New project name" /><button className="button button-primary" disabled={!idea.trim()}>＋ Add project</button></form>
        <div className="pipeline-grid">
          {counts.map(({ stage, count }, index) => <div className="pipeline-column" key={stage}>
            <div className="pipeline-column-head"><div><span className="stage-number">0{index + 1}</span><h3>{stage}</h3></div><span className="stage-count">{count}</span></div>
            <div className="pipeline-cards">{queue.filter((item) => item.stage === stage).map((item) => <article className="build-card" key={item.id}>
              <div className="build-card-title">{item.name}</div><p>{item.reason}</p>
              <div className="build-card-actions">{stage !== "Idea" && <button onClick={() => moveItem(item.id, -1)}>← Back</button>}{stage !== "Published" && <button className="next-action" onClick={() => moveItem(item.id, 1)}>Next stage →</button>}<button className="remove-action" onClick={() => removeItem(item.id)} aria-label={"Remove " + item.name}>×</button></div>
            </article>)}
              {count === 0 && <div className="column-empty">Nothing here yet</div>}
            </div>
          </div>)}
        </div>
        {message && <p className="queue-message" aria-live="polite">{message}</p>}
      </section>}

      <footer className="footer"><span>MAKERWORLD RADAR <i>•</i> BUILT FOR MAKERS</span><span>Ideas are the beginning. Making is the advantage.</span></footer>
    </main>
  );
}

function Stat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <article className="stat-card"><span className="stat-label">{label}</span><strong>{value}</strong><small>{detail}</small></article>;
}
