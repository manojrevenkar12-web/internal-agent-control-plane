import { Empty } from "../../components/State";
import type { App, Study } from "../../data/types";

const POLICIES: [string, string][] = [["LIGHT", "Light controls for all"], ["STRICT", "Review everything"], ["TIERED_DECLARED", "Tiers from declarations"], ["TIERED", "Tiers from code (control plane)"]];
const W = 460, H = 280, L = 48, R = 20, T = 16, B = 40;

export function Apps({ s, apps }: { s: Study; apps: App[] }) {
  const pts = POLICIES.map(([k, label]) => ({ k, label, x: s.apps[k]?.reviewDays ?? 0, y: s.apps[k]?.expected ?? 0 }));
  const mx = Math.max(...pts.map((p) => p.x), 1) * 1.08, my = Math.max(...pts.map((p) => p.y), 1) * 1.15;
  const x = (v: number) => L + (v / mx) * (W - L - R), y = (v: number) => H - B - (v / my) * (H - B - T);
  return (
    <div className="two">
      <div className="box">
        <h3>Incidents against review time, a quarter</h3>
        <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Expected incidents against review days for four guardrail policies">
          {[0, my / 2].map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--rule)" /><text x={L - 8} y={y(t) + 4} textAnchor="end">{t.toFixed(1)}</text></g>)}
          <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle">review days a quarter</text>
          {[0, 200, 400].map((t) => <text key={t} x={x(t)} y={H - 22} textAnchor="middle">{t}</text>)}
          {pts.map((p) => {
            const cp = p.k === "TIERED";
            return (
              <g key={p.k}>
                <circle cx={x(p.x)} cy={y(p.y)} r={cp ? 7 : 5} fill={cp ? "var(--cp)" : "var(--ink-soft)"} stroke="var(--card)" strokeWidth={2}><title>{`${p.label}: ${p.y.toFixed(2)} expected incidents, ${p.x.toFixed(0)} review days`}</title></circle>
                <text className={cp ? "label" : undefined} x={x(p.x) + (p.x > mx * 0.7 ? -10 : 12)} y={y(p.y) + (p.k === "STRICT" ? 22 : -12)}
                  textAnchor={p.x > mx * 0.7 ? "end" : p.k === "TIERED_DECLARED" ? "end" : "start"}>{p.label}</text>
              </g>
            );
          })}
        </svg>
      </div>
      <div>
        <h3 style={{ marginBottom: 8 }}>Apps landed this quarter</h3>
        {apps.length ? (
          <div className="apps">
            {[...apps].sort((a, b) => b.mismatches.length - a.mismatches.length).slice(0, 9).map((a) => (
              <div key={a.name} className="app">
                <span><b>{a.name}</b>{a.mismatches.map((m) => <span key={m} className="mismatch">{m}</span>)}</span>
                <span className="tier">{a.tier}<span className="soft small" style={{ display: "block", fontWeight: 400 }}>{a.reviewDays ? `${a.reviewDays}-day review` : "no review"}</span></span>
              </div>
            ))}
          </div>
        ) : <Empty>No apps assessed yet.</Empty>}
      </div>
    </div>
  );
}
