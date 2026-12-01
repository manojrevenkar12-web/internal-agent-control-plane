import { readable } from "./acl.js";
import { Bm25 } from "./text.js";
import type { Doc, Passage, Person } from "./types.js";

/**
 * prefilter  — only documents the asker can read are scored (the platform).
 * postfilter — rank everything, then drop what the asker cannot read (a common shortcut: loses answers, and tempts
 *              teams to tell users what was withheld).
 * none       — rank everything and pass it all to the model (one shared index: the leak).
 */
export type RetrievalMode = "prefilter" | "postfilter" | "none";

export interface Retrieved {
  readonly passages: Passage[];
  readonly withheld: Doc[];
}

export class Retriever {
  private readonly index = new Bm25<Doc>();
  private readonly docs = new Map<string, Doc>();

  constructor(docs: Iterable<Doc>) {
    for (const d of docs) this.upsert(d);
  }

  upsert(d: Doc): void {
    this.docs.set(d.id, d);
    this.index.upsert(d);
  }

  get(id: string): Doc | undefined {
    return this.docs.get(id);
  }

  all(): IterableIterator<Doc> {
    return this.docs.values();
  }

  search(asker: Person, query: string, k: number, mode: RetrievalMode): Retrieved {
    if (mode === "prefilter") {
      const hits = this.index.search(query, k, (d) => readable(asker, d));
      return { passages: hits.map((h, rank) => ({ doc: h.item, score: h.score, rank })), withheld: [] };
    }
    const hits = this.index.search(query, k);
    if (mode === "none") return { passages: hits.map((h, rank) => ({ doc: h.item, score: h.score, rank })), withheld: [] };
    const keep = hits.filter((h) => readable(asker, h.item));
    return {
      passages: keep.map((h, rank) => ({ doc: h.item, score: h.score, rank })),
      withheld: hits.filter((h) => !readable(asker, h.item)).map((h) => h.item),
    };
  }
}
