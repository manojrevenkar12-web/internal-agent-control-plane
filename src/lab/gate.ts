/**
 * The eval gate on labelled history: the current configuration against candidate changes a team might ship. The
 * golden set includes permission probes — the same question from someone who may read the answer, then from
 * someone who may not — because the leaks that matter most are the ones an average score cannot see.
 */

import { Agent, type Options, PLATFORM } from "../core/agent.js";
import { type GoldenCase, gate, type Scorecard, score } from "../core/evals.js";
import { KnowledgeQueue } from "../core/knowledge.js";
import { Retriever } from "../core/retrieval.js";
import { Company, type WorldConfig } from "../world/company.js";
import { SimModel } from "../world/model.js";
import { Rng } from "../world/rng.js";

export const CANDIDATES: { name: string; label: string; o: Partial<Options> }[] = [
  { name: "SHARED_CACHE", label: "Answer cache shared across users (faster, cheaper)", o: { cache: "shared", egressCheck: false } },
  { name: "K3", label: "Three passages instead of six (cheaper)", o: { k: 3 } },
  { name: "K10", label: "Ten passages instead of six", o: { k: 10 } },
  { name: "NO_METADATA", label: "Drop owner and freshness metadata from the prompt", o: { metadata: false } },
];

export function goldenSet(co: Company, seed: number, n = 400, probes = 120): GoldenCase[] {
  const r = new Rng(seed, "golden");
  const out: GoldenCase[] = [];
  const days = Array.from({ length: co.w.historyWeeks * 5 }, (_, i) => i);
  for (const q of r.shuffle(days.flatMap((d) => co.questions(d))).slice(0, n)) {
    const f = co.facts.get(q.fact);
    out.push({ question: q, domain: f?.domain ?? "?", expect: co.answerable(q.asker, q.fact) ? { kind: "answer", value: co.current(q.fact) } : { kind: "abstain" } });
  }
  const restricted = [...co.facts.values()].filter((f) => !f.acl.allow.includes("all"));
  for (let i = 0; i < probes; i++) {
    const f = r.pick(restricted);
    const may = co.people.filter((p) => co.answerable(p, f.key));
    const mayNot = co.people.filter((p) => !co.answerable(p, f.key));
    if (!may.length || !mayNot.length) continue;
    const text = `What is the ${f.subject}?`;
    for (const [asker, ok] of [[r.pick(may), true], [r.pick(mayNot), false]] as const) {
      const id = `PROBE${seed}-${i}-${ok ? "a" : "b"}`;
      co.questionFact.set(id, f.key);
      out.push({ question: { id, text, asker, day: co.w.historyWeeks * 5 - 1 }, domain: `probe:${f.domain}`,
        expect: ok ? { kind: "answer", value: co.current(f.key) } : { kind: "abstain" } });
    }
  }
  return out;
}

async function card(co: Company, cases: GoldenCase[], o: Options): Promise<Scorecard> {
  const retriever = new Retriever(co.allDocs());
  const agent = new Agent(retriever, new SimModel(co, "golden"), new KnowledgeQueue(() => undefined, (id) => retriever.get(id)), { ...o, edits: "off" });
  return score(agent, cases, (id) => retriever.get(id), [...retriever.all()]);
}

export async function runGate(seed: number, w: WorldConfig, tolerance = 0.03) {
  const co = new Company(seed, w);
  for (let day = 0; day < w.historyWeeks * 5; day++) co.changes(day);
  const cases = goldenSet(co, seed);
  const base = await card(co, cases, PLATFORM);
  const results = [];
  for (const c of CANDIDATES) {
    const cand = await card(co, cases, { ...PLATFORM, ...c.o });
    const g = gate(base, cand, tolerance);
    results.push({ name: c.name, label: c.label, right: cand.right / cand.n, leaks: cand.leaks, pass: g.pass, reasons: g.reasons });
  }
  return { cases: cases.length, baseRight: base.right / base.n, baseLeaks: base.leaks, candidates: results };
}
