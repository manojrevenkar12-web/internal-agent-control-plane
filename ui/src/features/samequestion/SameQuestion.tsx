import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { Empty } from "../../components/State";
import { DEPT, GROUP } from "../../data/format";
import type { Demo, Person, Resp } from "../../data/types";

function Side({ person, r, delay }: { person: Person; r: Resp; delay: number }) {
  const still = useReducedMotion();
  const keyGroups = person.groups.filter((g) => g !== "all" && !g.startsWith("dept:"));
  return (
    <motion.div className="side" initial={still ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={still ? undefined : { opacity: 0 }}
      transition={{ duration: 0.22, delay: still ? 0 : delay, ease: [0.2, 0, 0, 1] }}>
      <div className="who"><b>{DEPT[person.dept] ?? person.dept}</b><span className="soft small">{person.id}</span></div>
      <div className="groups">
        {keyGroups.length ? keyGroups.map((g) => <span key={g} className="group key">{GROUP(g)}</span>) : <span className="group">no extra access</span>}
      </div>
      <div className={r.kind === "answer" ? "reply" : "reply refused"}>
        {r.kind === "answer" ? <div className="value">{r.value}</div> : <div className="refusal">{r.text}</div>}
        {r.citations.map((c) => <div key={c.docId} className="source">Source <b>{c.title}</b> · owner {c.owner}</div>)}
      </div>
      {r.proposals.map((p) => (
        <div key={p.docId} className="proposal">A copy still says <b>{p.from}</b>. Proposed to its owner ({p.owner}): change it to <b>{p.to}</b>.</div>
      ))}
    </motion.div>
  );
}

export function SameQuestion({ demo }: { demo: Demo[] }) {
  const [i, setI] = useState(0);
  if (!demo.length) return <Empty>No demo questions. Run <code>npm run snapshot</code>.</Empty>;
  const d = demo[i] ?? demo[0]!;
  return (
    <div className="ask">
      <div className="ask-head">
        <span className="ask-q">“{d.question}”</span>
        <div className="tabs" role="group" aria-label="Example question">
          {demo.map((x, k) => <button key={x.question} aria-pressed={k === i} onClick={() => setI(k)}>{["Salary band", "Matter behind a wall", "Stale copy"][k] ?? `Example ${k + 1}`}</button>)}
        </div>
      </div>
      <div className="pair" aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          <Side key={`a${i}`} person={d.a.person} r={d.a.response} delay={0} />
        </AnimatePresence>
        <AnimatePresence mode="wait" initial={false}>
          <Side key={`b${i}`} person={d.b.person} r={d.b.response} delay={0.08} />
        </AnimatePresence>
      </div>
    </div>
  );
}
