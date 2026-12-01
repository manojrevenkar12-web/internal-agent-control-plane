import type { AnswerRequest, ModelAnswer, ModelClient } from "../core/types.js";
import type { Company } from "./company.js";
import { Rng } from "./rng.js";

/**
 * A simulated model provider behind the platform's ModelClient interface. It reads what the passages say about the
 * asked fact; with metadata it prefers the source of truth and the newest edit, without it the top-ranked passage.
 * It misreads sometimes, and when the passages do not answer it makes something up unless told it may abstain.
 * Draws are keyed by question, so every design sees the same luck.
 */
export class SimModel implements ModelClient {
  readonly name = "sim-model";
  calls = 0;

  constructor(private readonly co: Company, private readonly tag = "model") {}

  async answer(req: AnswerRequest): Promise<ModelAnswer> {
    this.calls += 1;
    const m = this.co.w.model;
    const q = req.question;
    const key = this.co.questionFact.get(q.id);
    const r = new Rng(this.co.seed, this.tag, q.id);
    const usd = m.usdPerPassage * Math.max(1, req.passages.length);
    if (!key) return { value: null, citations: [], extracted: {}, usd };
    const holding = req.passages.filter((p) => this.co.docFacts(p.doc.id).has(key));
    const extracted: Record<string, string> = {};
    for (const p of holding) extracted[p.doc.id] = r.chance(m.extractError) ? this.co.randomValue(key, r) : (this.co.docFacts(p.doc.id).get(key) as string);
    if (!holding.length) {
      const h = req.allowAbstain ? m.hallucinateAbstain : m.hallucinateNoAbstain;
      if (!r.chance(h) || !req.passages.length) return { value: null, citations: [], extracted, usd };
      return { value: this.co.randomValue(key, r), citations: [req.passages[0]?.doc.id as string], extracted, usd };
    }
    let chosen = holding[0];
    if (req.withMetadata) {
      const best = [...holding].sort((a, b) => Number(b.doc.canonical) - Number(a.doc.canonical) || b.doc.updated - a.doc.updated)[0];
      chosen = r.chance(m.pickFreshWithMetadata) ? best : r.pick(holding);
    } else {
      chosen = r.chance(m.pickTop) ? holding[0] : r.pick(holding);
    }
    const doc = chosen?.doc;
    if (!doc) return { value: null, citations: [], extracted, usd };
    const v = r.chance(m.read) ? (this.co.docFacts(doc.id).get(key) as string) : this.co.randomValue(key, r);
    return { value: v, citations: [doc.id], extracted, usd };
  }
}
