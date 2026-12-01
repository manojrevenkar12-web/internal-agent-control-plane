import type { Doc, Proposal } from "./types.js";

/**
 * Knowledge stays owned by the domain that wrote it. When the agent sees a copy that disagrees with the source of
 * truth, it proposes the fix to the copy's owner; it changes nothing itself unless the policy says so.
 */
export type EditPolicy = "approve" | "auto" | "off";

export interface Applied {
  readonly proposal: Proposal;
  readonly doc: Doc;
}

export class KnowledgeQueue {
  private readonly pending = new Map<string, Proposal>(); // one open proposal per document
  private seq = 0;

  constructor(private readonly onApply: (d: Doc, p: Proposal) => void, private readonly get: (id: string) => Doc | undefined) {}

  /** Returns the proposal if it is new for its document. */
  propose(p: Omit<Proposal, "id">): Proposal | null {
    if (this.pending.has(p.docId)) return null;
    const full: Proposal = { ...p, id: `P${++this.seq}` };
    this.pending.set(p.docId, full);
    return full;
  }

  open(): Proposal[] {
    return [...this.pending.values()];
  }

  /** Apply a proposal: replace the old value in the copy, stamp the edit day. Returns null if the copy moved on. */
  apply(id: string, day: number): Applied | null {
    const p = [...this.pending.values()].find((x) => x.id === id);
    if (!p) return null;
    this.pending.delete(p.docId);
    const d = this.get(p.docId);
    if (!d || !d.text.includes(p.from)) return null;
    const doc: Doc = { ...d, text: d.text.split(p.from).join(p.to), updated: day };
    this.onApply(doc, p);
    return { proposal: p, doc };
  }

  reject(id: string): boolean {
    const p = [...this.pending.values()].find((x) => x.id === id);
    if (!p) return false;
    this.pending.delete(p.docId);
    return true;
  }
}
