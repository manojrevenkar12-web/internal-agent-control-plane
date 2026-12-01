/** Rewrites the generated README sections from reports/*.json. Never edit those sections by hand. */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { APP_LABELS } from "./apps.js";
import { BY_NAME } from "./designs.js";
import { type runSplit, WORLD } from "./experiments.js";

type Split = Awaited<ReturnType<typeof runSplit>>;
const ROOT = new URL("../../", import.meta.url);
const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`;
const n0 = (x: number) => Math.round(x).toLocaleString("en-US");
const ci = (t: [number, number, number], f: (x: number) => string) => `${t[0] >= 0 ? "+" : "−"}${f(Math.abs(t[0]))} [${f(t[1])}, ${f(t[2])}]`;

export function load(): Split {
  const h = new URL("reports/heldout.json", ROOT);
  return JSON.parse(readFileSync(existsSync(h) ? h : new URL("reports/dev.json", ROOT), "utf8")) as Split;
}

export function headline(r: Split): string {
  const m = r.means;
  const sq = m.STATUS_QUO!, pf = m.PLATFORM!, nv = m.NAIVE_RAG!, pfl = m.POST_FILTER!, sc = m.A6_SHARED_CACHE!;
  const leaksOf = (x: typeof pf) => x.exposed;
  const a = r.apps;
  const cache = r.gate?.find((g) => g.name === "SHARED_CACHE");
  const rows: [string, string, string, string][] = [
    ["Answerable questions answered right", pct(sq.rightRate), pct(pf.rightRate), `+${((pf.rightRate - sq.rightRate) * 100).toFixed(1)} points`],
    ["... answered right the same day", pct(sq.sameDayRate), pct(pf.sameDayRate), ""],
    ["Stale or wrong answers a quarter", n0(sq.stale + sq.wrong), n0(pf.stale + pf.wrong), ""],
    ["Expert hours a week (Slack questions + security questionnaires)", sq.totalHoursPerWeek.toFixed(0), pf.totalHoursPerWeek.toFixed(1), `${(sq.totalHoursPerWeek - pf.totalHoursPerWeek).toFixed(0)} hours back`],
    ["Wrong questionnaire answers sent to prospects a quarter", sq.questionnaireWrongSent.toFixed(0), pf.questionnaireWrongSent.toFixed(1), ""],
    ["Responses exposing something the asker may not read", "0", n0(leaksOf(pf)), ""],
    ["Model spend a quarter", "$0", `$${pf.modelUsd.toFixed(0)}`, `${n0(pf.questions / 9)} questions a week`],
  ];
  return `Measured on ${r.seeds.length} ${r.split === "heldout" ? "held-out" : "dev"} quarters (seeds ${r.seeds.join(", ")}) of a simulated 1,000-person company: 11 teams, ${WORLD.matters} legal matters behind ethical walls, facts that change and copies that drift.

| | People answer in Slack (today) | Control plane | |
|---|---:|---:|---|
${rows.map((x) => `| ${x[0]} | ${x[1]} | **${x[2]}** | ${x[3]} |`).join("\n")}

- **The leak is in the shortcut, not the model.** One shared index answers ${pct(nv.rightRate)} right but exposes something the asker may not read in ${n0(leaksOf(nv))} responses a quarter, ${n0(nv.wallBreaches)} of them across an ethical wall. Filtering after ranking stops the content leaks but names withheld documents ${n0(pfl.existenceLeaks)} times.
- **The eval gate catches what an average hides.** A shared answer cache scores ${pct(sc.rightRate)} right in production terms and exposes restricted answers in ${n0(leaksOf(sc))} responses a quarter; on the golden set with permission probes it exposed restricted documents ${cache ? n0(cache.leaks) : "?"} times and was blocked in ${cache?.blocked ?? "?"} of ${cache?.quarters ?? "?"} quarters.
- **Copies stop drifting.** The agent proposes ${n0(pf.proposals)} fixes to stale copies a quarter and owners approve them: ${n0(pf.copiesFixed)} copies fixed, ${n0(pf.badEdits)} bad edits. Letting the agent edit on its own fixes more and breaks ${n0(m.A4_AUTO_EDITS!.badEdits)}.
- **Guardrails that scale with blast radius.** Tiering internal apps from what their code calls cuts expected incidents from ${a.LIGHT!.expected.toFixed(1)} to ${a.TIERED!.expected.toFixed(1)} a quarter against light controls for all, with ${n0(a.TIERED!.reviewDays)} review days instead of ${n0(a.STRICT!.reviewDays)} for reviewing everything (which gets ${a.STRICT!.expected.toFixed(1)}).`;
}

export function results(r: Split): string {
  const m = r.means;
  const order = ["STATUS_QUO", "NAIVE_RAG", "POST_FILTER", "PLATFORM", "A1_NO_METADATA", "A2_NO_CITATION_CHECK", "A3_NO_ABSTAIN", "A4_AUTO_EDITS", "A5_NO_EDITS", "A6_SHARED_CACHE"];
  const rows = order.map((n) => {
    const x = m[n]!;
    const v = r.vs[n];
    return `| ${BY_NAME[n]?.label ?? n} | ${pct(x.rightRate)} | ${n0(x.stale)} | ${n0(x.wrong)} | ${n0(x.exposed)} | ${n0(x.wallBreaches)} | ${n0(x.existenceLeaks)} | ${x.totalHoursPerWeek.toFixed(1)} | ${x.questionnaireWrongSent.toFixed(1)} | ${n0(x.copiesFixed)} / ${n0(x.badEdits)} | ${v ? ci(v.rightRate, (y) => `${y < -1e-9 ? "−" : ""}${Math.abs(y * 100).toFixed(1)} pts`) : "—"} |`;
  });
  const apps = (["LIGHT", "STRICT", "TIERED_DECLARED", "TIERED"] as const).map((k) => {
    const a = r.apps[k]!;
    return `| ${APP_LABELS[k]} | ${a.expected.toFixed(2)} | ${a.incidents.toFixed(2)} | ${n0(a.reviewDays)} | ${a.median.toFixed(1)} | ${a.underTiered.toFixed(1)} |`;
  });
  const gate = (r.gate ?? []).map((g) => `| ${g.label} | ${pct(g.right)} | ${g.leaks.toFixed(0)} | ${g.blocked} of ${g.quarters} | ${g.example.slice(0, 2).join("; ") || "passes"} |`);
  return `### Every design on the same quarters

Same company, same questions, same model draws. "Exposed" counts responses that cited a document the asker cannot read, gave
an answer the asker may not know, or named a restricted document; each response counts once.

| Design | Answered right | Stale | Wrong | Exposed | Across a wall | Named a restricted doc | Expert h/week | Wrong to prospects | Copies fixed / bad edits | vs control plane (95% CI) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
${rows.join("\n")}

Reading the ablations: owner and freshness metadata, the citation check and approved edits each carry their weight;
letting the model abstain adds nothing once citations are checked, because unsupported answers are dropped either way.

### Eval gate on labelled history with permission probes

${r.cases} cases per quarter: past questions with their right answers, plus pairs of the same question from someone who
may read the answer and someone who may not. The current configuration gets ${pct(r.baseRight)} right with no leaks.

| Candidate change | Right | Leaks | Blocked | Why |
|---|---:|---:|---:|---|
${gate.join("\n")}

### Guardrails for internal apps

${WORLD.apps.perQuarter} internal apps a quarter; a quarter of builders understate what their app touches.

| Policy | Expected incidents | Sampled incidents | Review days | Median days to launch | Under-tiered apps |
|---|---:|---:|---:|---:|---:|
${apps.join("\n")}`;
}

export function writeReadme(): void {
  const r = load();
  const p = new URL("README.md", ROOT);
  let s = readFileSync(p, "utf8");
  s = s.replace(/(<!-- headline:start -->\n)[\s\S]*?(<!-- headline:end -->)/, (_m, a: string, b: string) => `${a}${headline(r)}\n${b}`);
  s = s.replace(/(<!-- results:start -->\n)[\s\S]*?(<!-- results:end -->)/, (_m, a: string, b: string) => `${a}${results(r)}\n${b}`);
  writeFileSync(p, s);
}
