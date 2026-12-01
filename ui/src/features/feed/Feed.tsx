import { Empty } from "../../components/State";
import { DEPT } from "../../data/format";
import type { Example } from "../../data/types";

export function Feed({ items }: { items: Example[] }) {
  const picks = items.filter((e) => e.kind === "answer" && (e.flags.length || e.proposal)).slice(0, 6);
  if (!picks.length) return <Empty>No flagged answers in this quarter.</Empty>;
  return (
    <div className="feed">
      {picks.map((e, k) => (
        <div key={k} className="item">
          <q>{e.question}</q>
          <span className="soft">asked by {DEPT[e.askerDept] ?? e.askerDept} · {e.text}</span>
          {e.flags.map((f) => <span key={f} className="flag">{f}</span>)}
          {e.proposal && <span className="flag" style={{ color: "var(--alt)" }}>Proposed to the copy's owner: {e.proposal}</span>}
        </div>
      ))}
    </div>
  );
}
