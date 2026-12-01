import { pct } from "../../data/format";
import type { Study } from "../../data/types";

export function Gate({ s }: { s: Study }) {
  return (
    <div className="gate">
      {s.gate.map((g) => {
        const blocked = g.blocked > 0;
        return (
          <div key={g.name} className="gate-row">
            <span className={`verdict ${blocked ? "blocked" : "passes"}`}>{blocked ? `Blocked ${g.blocked}/${g.quarters}` : "Ships"}</span>
            <div>
              <b>{g.label}</b> <span className="soft small">· {pct(g.right)} right, {g.leaks.toFixed(0)} leaks</span>
              {g.example.length > 0 && <ul>{g.example.slice(0, 2).map((x) => <li key={x}>{x}</li>)}</ul>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
