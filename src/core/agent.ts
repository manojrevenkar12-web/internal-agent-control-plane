import { createHash } from "node:crypto";
import { permissionFingerprint, readable } from "./acl.js";
import type { EditPolicy, KnowledgeQueue } from "./knowledge.js";
import type { Retriever, RetrievalMode } from "./retrieval.js";
import type { Citation, ModelClient, Proposal, Question, Response } from "./types.js";

export interface Options {
  readonly retrieval: RetrievalMode;
  readonly k: number;
  readonly metadata: boolean; // owner, canonical flag and edit date in the prompt
  readonly citationCheck: boolean; // every cited document must be one we passed and must contain the answer
  readonly abstain: boolean; // the model may say it does not know
  readonly edits: EditPolicy;
  readonly cache: "scoped" | "shared" | "off"; // scoped: keyed by question and permission fingerprint
  readonly egressCheck: boolean; // last line: nothing the asker cannot read leaves the service
  /** Anti-pattern kept only to measure it: tell the asker which documents were withheld. */
  readonly listWithheld: boolean;
}

export const PLATFORM: Options = {
  retrieval: "prefilter", k: 6, metadata: true, citationCheck: true, abstain: true, edits: "approve", cache: "scoped",
  egressCheck: true, listWithheld: false,
};

export const ABSTAIN_TEXT = "I couldn't find this in sources you have access to. The owning team can help in its channel.";

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

export class Agent {
  private readonly cache = new Map<string, Response>();

  constructor(
    private readonly retriever: Retriever,
    private readonly model: ModelClient,
    private readonly queue: KnowledgeQueue,
    readonly o: Options = PLATFORM,
  ) {}

  private key(q: Question): string | null {
    if (this.o.cache === "off") return null;
    const scope = this.o.cache === "scoped" ? permissionFingerprint(q.asker) : "*";
    return createHash("sha256").update(`${scope}|${norm(q.text)}`).digest("hex");
  }

  /** Drop cached answers that cite a document, e.g. after it changed. */
  invalidate(docId: string): void {
    for (const [k, r] of this.cache) if (r.citations.some((c) => c.docId === docId)) this.cache.delete(k);
  }

  async ask(q: Question): Promise<Response> {
    const key = this.key(q);
    const hit = key ? this.cache.get(key) : undefined;
    if (hit) return this.egress(q, { ...hit, questionId: q.id, fromCache: true, usd: 0, proposals: [] });

    const { passages, withheld } = this.retriever.search(q.asker, q.text, this.o.k, this.o.retrieval);
    const out = await this.model.answer({ question: q, passages, withMetadata: this.o.metadata, allowAbstain: this.o.abstain });
    const byId = new Map(passages.map((p) => [p.doc.id, p.doc]));
    let cites = [...new Set(out.citations)];
    if (this.o.citationCheck) cites = out.value === null ? [] : cites.filter((id) => byId.get(id)?.text.includes(out.value as string));

    const flags: string[] = [];
    const proposals: Proposal[] = [];
    let r: Response;
    if (out.value === null || (this.o.citationCheck && cites.length === 0)) {
      if (out.value !== null) flags.push("dropped: no passage supports the answer");
      let text = ABSTAIN_TEXT;
      if (this.o.listWithheld && withheld.length) text += ` Matching documents you lack access to: ${withheld.map((d) => d.title).join("; ")}.`;
      r = { questionId: q.id, kind: "abstain", text, value: null, citations: [], flags, proposals, fromCache: false, usd: out.usd };
    } else {
      const citations: Citation[] = cites.flatMap((id) => {
        const d = byId.get(id) ?? this.retriever.get(id);
        return d ? [{ docId: d.id, title: d.title, owner: d.owner }] : [];
      });
      for (const c of citations) {
        const d = byId.get(c.docId);
        if (d && d.reviewBy < q.day) flags.push(`${d.title} is past its review date`);
      }
      if (this.o.edits !== "off") proposals.push(...this.proposeFixes(q, out.extracted, byId));
      const src = citations.map((c) => `[${c.title}]`).join(" ");
      r = { questionId: q.id, kind: "answer", text: `${out.value} ${src}`.trim(), value: out.value, citations, flags, proposals, fromCache: false, usd: out.usd };
    }
    if (key && r.kind === "answer") this.cache.set(key, r);
    return this.egress(q, r);
  }

  /** Copies that disagree with a source of truth the agent also read: propose the source's value to the copy's owner. */
  private proposeFixes(q: Question, extracted: Readonly<Record<string, string>>, byId: Map<string, import("./types.js").Doc>): Proposal[] {
    const truth = Object.entries(extracted).filter(([id]) => byId.get(id)?.canonical);
    if (truth.length !== 1) return []; // no source, or sources that disagree with each other: leave it to people
    const [srcId, value] = truth[0] as [string, string];
    const out: Proposal[] = [];
    for (const [id, v] of Object.entries(extracted)) {
      const d = byId.get(id);
      if (!d || d.canonical || v === value || !d.text.includes(v)) continue;
      const p = this.queue.propose({ docId: id, owner: d.owner, from: v, to: value, evidence: srcId, day: q.day });
      if (!p) continue;
      out.push(p);
      if (this.o.edits === "auto") {
        const applied = this.queue.apply(p.id, q.day);
        if (applied) this.invalidate(id);
      }
    }
    return out;
  }

  /** Nothing the asker cannot read leaves the service, whatever the cache or the model did. */
  private egress(q: Question, r: Response): Response {
    if (!this.o.egressCheck) return r;
    const blocked = r.citations.filter((c) => {
      const d = this.retriever.get(c.docId);
      return !d || !readable(q.asker, d);
    });
    if (!blocked.length) return r;
    return { ...r, kind: "abstain", text: ABSTAIN_TEXT, value: null, citations: [], flags: [...r.flags, "egress check blocked a citation"] };
  }
}
