import { useState } from "react";
import { Empty } from "../../components/State";
import type { Day } from "../../data/types";

const W = 1060, H = 260, L = 44, R = 150, T = 14, B = 30;

export function Drift({ cp, today }: { cp: Day[]; today: Day[] }) {
  const [hover, setHover] = useState<number | null>(null);
  if (!cp.length || !today.length) return <Empty>No traced days. Run <code>npm run snapshot</code>.</Empty>;
  const max = Math.max(...cp.map((d) => d.staleCopies), ...today.map((d) => d.staleCopies), 1);
  const x = (k: number) => L + (k / (cp.length - 1)) * (W - L - R);
  const y = (v: number) => H - B - (v / max) * (H - B - T);
  const path = (ds: Day[]) => ds.map((d, k) => `${k ? "L" : "M"}${x(k)},${y(d.staleCopies)}`).join(" ");
  const ticks = [0, Math.round(max / 2), max];
  const last = cp.length - 1;
  const h = hover;
  return (
    <div className="box">
      <div className="legend"><span><i style={{ background: "var(--today)" }} />people answer in Slack (today)</span><span><i style={{ background: "var(--cp)" }} />control plane</span></div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Copies stating an out-of-date value, each day of the quarter"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => { const b = e.currentTarget.getBoundingClientRect(); const px = ((e.clientX - b.left) / b.width) * W; setHover(Math.max(0, Math.min(last, Math.round(((px - L) / (W - L - R)) * last)))); }}>
        {ticks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--rule)" /><text x={L - 8} y={y(t) + 4} textAnchor="end">{t}</text></g>)}
        {[0, 15, 30, last].map((k) => <text key={k} x={x(k)} y={H - 8} textAnchor="middle">week {Math.floor((cp[k]?.day ?? 0) / 5) + 1}</text>)}
        <path d={path(today)} fill="none" stroke="var(--today)" strokeWidth={2} />
        <path d={path(cp)} fill="none" stroke="var(--cp)" strokeWidth={2} />
        <text className="label" x={x(last) + 10} y={y(today[last]?.staleCopies ?? 0) + 4}>{today[last]?.staleCopies} stale</text>
        <text className="label" x={x(last) + 10} y={y(cp[last]?.staleCopies ?? 0) + 4}>{cp[last]?.staleCopies} stale</text>
        {h !== null && <line x1={x(h)} x2={x(h)} y1={T} y2={H - B} stroke="var(--rule-strong)" />}
      </svg>
      {h !== null && (
        <div className="tip" style={{ left: `${(x(h) / W) * 100}%`, top: 48 }}>
          week {Math.floor((cp[h]?.day ?? 0) / 5) + 1}: today {today[h]?.staleCopies} stale copies · control plane {cp[h]?.staleCopies} ({cp[h]?.fixed} fixed that day)
        </div>
      )}
    </div>
  );
}
