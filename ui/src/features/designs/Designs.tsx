import { LABEL, n0, pct } from "../../data/format";
import type { Study } from "../../data/types";

const ORDER = ["STATUS_QUO", "NAIVE_RAG", "POST_FILTER", "PLATFORM", "A1_NO_METADATA", "A2_NO_CITATION_CHECK", "A3_NO_ABSTAIN", "A4_AUTO_EDITS", "A5_NO_EDITS", "A6_SHARED_CACHE"];

export function Designs({ s }: { s: Study }) {
  return (
    <div className="scroll">
      <table>
        <thead><tr><th>Design</th><th>Answered right</th><th>Stale</th><th>Wrong</th><th>Exposed</th><th>Across a wall</th><th>Expert h/week</th><th>Copies fixed / bad edits</th></tr></thead>
        <tbody>
          {ORDER.filter((n) => s.means[n]).map((n) => {
            const m = s.means[n]!;
            return (
              <tr key={n} className={n === "PLATFORM" ? "key" : undefined}>
                <td>{LABEL[n] ?? n}</td>
                <td>{pct(m.rightRate)}</td>
                <td>{n0(m.stale)}</td>
                <td>{n0(m.wrong)}</td>
                <td className={m.exposed >= 1 ? "exposed" : "zero"}>{n0(m.exposed)}</td>
                <td className={m.wallBreaches >= 1 ? "exposed" : undefined}>{n0(m.wallBreaches)}</td>
                <td>{m.totalHoursPerWeek.toFixed(1)}</td>
                <td>{n0(m.copiesFixed)} / {n0(m.badEdits)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
