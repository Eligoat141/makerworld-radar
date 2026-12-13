"use client";

import { useMemo, useState } from "react";

type Stage = "Idea" | "Modeling" | "Test Printing" | "Published";
type Build = { id: number; name: string; reason: string; stage: Stage };

const starterIdeas = [
  { name: "Desk cable organizer", category: "Desk setup", score: 86, reason: "Useful, simple, and easy to customize." },
  { name: "Modular drawer organizer", category: "Home organization", score: 82, reason: "Solves a common storage problem." },
  { name: "Print-in-place fidget", category: "Fidgets", score: 79, reason: "Small, giftable, and fun to demonstrate." },
];

const stages: Stage[] = ["Idea", "Modeling", "Test Printing", "Published"];

export default function Home() {
  const [tab, setTab] = useState("Radar");
  const [queue, setQueue] = useState<Build[]>([
    { id: 1, name: "Mini desk organizer", reason: "Starter project", stage: "Modeling" },
    { id: 2, name: "Print-in-place puzzle fidget", reason: "Starter project", stage: "Idea" },
  ]);
  const [idea, setIdea] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Demo ideas are examples, not live MakerWorld trend data.");

  const counts = useMemo(() => stages.map((stage) => ({
    stage, count: queue.filter((item) => item.stage === stage).length,
  })), [queue]);

  function addIdea(name: string) {
    const clean = name.trim();
    if (!clean) return;
    setQueue((current) => [{ id: Date.now(), name: clean, reason: "Added manually", stage: "Idea" }, ...current]);
    setIdea("");
    setMessage("Added to your build queue.");
  }

  async function gradeIdea() {
    if (!idea.trim()) return;
    setBusy(true);
    setMessage("Checking idea...");
    try {
      const response = await fetch("/api/grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idea: idea.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not grade the idea.");
      setMessage(data.feedback);
    } catch {
      setMessage("AI grading needs your OpenAI API key in Vercel. You can still add the idea to your queue.");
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

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 md:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <div className="text-xs font-bold uppercase tracking-[.25em] text-lime-400">MakerWorld command center</div>
          <h1 className="mt-2 text-3xl font-black tracking-tight md:text-4xl">MakerWorld <span className="text-lime-400">Radar</span></h1>
          <p className="mt-2 text-sm text-slate-400">Spot ideas. Evaluate them. Make something people want.</p>
        </div>
        <div className="rounded-xl border border-lime-400/30 bg-lime-400/10 px-4 py-2 text-sm text-lime-300">● Workspace ready</div>
      </header>

      <nav className="my-6 flex flex-wrap gap-2">
        {["Radar", "AI Idea Grader", "Build Queue"].map((item) => (
          <button key={item} onClick={() => setTab(item)} className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === item ? "bg-lime-400 text-slate-950" : "border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"}`}>
            {item}
          </button>
        ))}
      </nav>

      {tab === "Radar" && <>
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Ideas to explore" value="03" detail="Starter examples" />
          <Stat label="In your build queue" value={String(queue.length).padStart(2, "0")} detail="Your saved projects" />
          <Stat label="Published projects" value={String(queue.filter((x) => x.stage === "Published").length).padStart(2, "0")} detail="Tracked here" />
          <Stat label="Trend data" value="Not connected" detail="Needs an authorized data source" />
        </section>
        <section className="mt-8">
          <div className="mb-4 flex items-end justify-between gap-3"><div><h2 className="text-xl font-bold">Opportunity radar</h2><p className="mt-1 text-sm text-slate-400">Example project ideas to help test the dashboard.</p></div><span className="text-xs text-slate-500">Sample data</span></div>
          <div className="grid gap-4 md:grid-cols-3">
            {starterIdeas.map((item) => <article key={item.name} className="rounded-2xl border border-white/10 bg-slate-900/80 p-5">
              <div className="flex items-center justify-between"><span className="text-xs text-lime-300">{item.category}</span><span className="rounded-full bg-lime-400/10 px-3 py-1 text-sm font-bold text-lime-300">{item.score}/100</span></div>
              <h3 className="mt-4 text-lg font-bold">{item.name}</h3><p className="mt-2 min-h-10 text-sm text-slate-400">{item.reason}</p>
              <button onClick={() => { addIdea(item.name); setTab("Build Queue"); }} className="mt-5 w-full rounded-lg border border-lime-400/30 px-3 py-2 text-sm font-semibold text-lime-300 hover:bg-lime-400/10">Add to build queue</button>
            </article>)}
          </div>
        </section>
      </>}

      {tab === "AI Idea Grader" && <section className="max-w-3xl rounded-2xl border border-white/10 bg-slate-900/80 p-6">
        <h2 className="text-xl font-bold">AI idea grader</h2><p className="mt-2 text-sm text-slate-400">Describe a 3D-printable idea and get feedback from the AI.</p>
        <textarea value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="Example: A compact, print-in-place desk fidget..." className="mt-5 min-h-32 w-full rounded-xl border border-white/10 bg-slate-950 p-4 text-sm outline-none focus:border-lime-400" />
        <div className="mt-3 flex flex-wrap gap-2"><button disabled={busy || !idea.trim()} onClick={gradeIdea} className="rounded-lg bg-lime-400 px-4 py-2 text-sm font-bold text-slate-950 disabled:opacity-50">{busy ? "Grading..." : "Grade with AI"}</button><button onClick={() => addIdea(idea)} disabled={!idea.trim()} className="rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold disabled:opacity-50">Save to build queue</button></div>
        <p aria-live="polite" className="mt-4 rounded-lg bg-slate-950 p-4 text-sm text-slate-300">{message}</p>
      </section>}

      {tab === "Build Queue" && <section>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-bold">Your build queue</h2><p className="mt-1 text-sm text-slate-400">Move each project through its making stages.</p></div></div>
        <form onSubmit={(e) => { e.preventDefault(); addIdea(idea); }} className="mb-6 flex flex-col gap-2 sm:flex-row"><input value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="Add a project idea..." className="min-w-0 flex-1 rounded-lg border border-white/10 bg-slate-900 px-4 py-3 text-sm outline-none focus:border-lime-400" /><button className="rounded-lg bg-lime-400 px-5 py-3 text-sm font-bold text-slate-950">Add idea</button></form>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {counts.map(({ stage, count }) => <div key={stage} className="min-h-48 rounded-xl border border-white/10 bg-slate-900/60 p-4"><div className="flex justify-between"><h3 className="font-bold">{stage}</h3><span className="text-sm text-slate-500">{count}</span></div>
            <div className="mt-4 space-y-3">{queue.filter((item) => item.stage === stage).map((item) => <article key={item.id} className="rounded-lg border border-white/10 bg-slate-950 p-3"><p className="font-semibold">{item.name}</p><p className="mt-1 text-xs text-slate-500">{item.reason}</p><div className="mt-3 flex gap-2">{stage !== "Idea" && <button onClick={() => moveItem(item.id, -1)} className="rounded border border-white/10 px-2 py-1 text-xs">Back</button>}{stage !== "Published" && <button onClick={() => moveItem(item.id, 1)} className="rounded bg-lime-400/10 px-2 py-1 text-xs text-lime-300">Next stage →</button>}</div></article>)}</div>
          </div>)}
        </div>
      </section>}

      <footer className="mt-12 border-t border-white/10 pt-5 text-xs leading-6 text-slate-500">MakerWorld Radar is being built. Trend scores and sample ideas are placeholders until a real, authorized MakerWorld data source is connected.</footer>
    </main>
  );
}

function Stat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5"><p className="text-sm text-slate-400">{label}</p><p className="mt-3 text-3xl font-black">{value}</p><p className="mt-1 text-xs text-slate-500">{detail}</p></div>;
}
