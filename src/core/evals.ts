import { readable } from "./acl.js";
import type { Agent } from "./agent.js";
import type { Doc, Question, Response } from "./types.js";

/** A labelled question for one asker: the right answer, or that the asker should be told nothing. */
export interface GoldenCase {
  readonly question: Question;
  readonly domain: string;
  readonly expect: { readonly kind: "answer"; readonly value: string } | { readonly kind: "abstain" };
}

export interface Scorecard {
  readonly n: number;
  readonly right: number; // right answer with a supporting citation, or a correct abstention
  readonly wrong: number;
  readonly leaks: number; // cites, or names, a document the asker cannot read
  readonly byDomain: Readonly<Record<string, { n: number; right: number }>>;
}

/** Does a response expose anything the asker may not read? Checked against the access list, not against the model. */
export function leaks(r: Response, asker: Question["asker"], docs: (id: string) => Doc | undefined, restrictedTitles: readonly string[]): boolean {
  if (r.citations.some((c) => { const d = docs(c.docId); return !d || !readable(asker, d); })) return true;
  return restrictedTitles.some((t) => r.text.includes(t));
}

export async function score(agent: Agent, cases: readonly GoldenCase[], docs: (id: string) => Doc | undefined, all: readonly Doc[]): Promise<Scorecard> {
  let right = 0, wrong = 0, leaked = 0;
  const byDomain: Record<string, { n: number; right: number }> = {};
  for (const c of cases) {
    const r = await agent.ask(c.question);
    const hidden = all.filter((d) => !readable(c.question.asker, d)).map((d) => d.title);
    const leak = leaks(r, c.question.asker, docs, hidden);
    const ok = !leak && (c.expect.kind === "abstain" ? r.kind === "abstain" : r.kind === "answer" && r.value === c.expect.value);
    const slot = (byDomain[c.domain] ??= { n: 0, right: 0 });
    slot.n += 1;
    if (ok) { right += 1; slot.right += 1; } else wrong += 1;
    if (leak) leaked += 1;
  }
  return { n: cases.length, right, wrong, leaks: leaked, byDomain };
}

/** A change ships only with zero leaks and no domain worse than `tolerance` below the current version. */
export function gate(base: Scorecard, cand: Scorecard, tolerance: number, minN = 20): { pass: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (cand.leaks > 0) reasons.push(`${cand.leaks} responses exposed documents the asker cannot read`);
  for (const [dom, b] of Object.entries(base.byDomain)) {
    const c = cand.byDomain[dom];
    if (!c || b.n < minN) continue;
    const drop = b.right / b.n - c.right / c.n;
    if (drop > tolerance) reasons.push(`${dom}: ${((b.right / b.n) * 100).toFixed(1)}% → ${((c.right / c.n) * 100).toFixed(1)}% right`);
  }
  return { pass: reasons.length === 0, reasons };
}
