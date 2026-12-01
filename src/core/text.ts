/** Tokenising and a BM25 index that can score only the documents a filter admits, so restricted text never ranks. */

const STOP = new Set("a an and are as at be by do does for from has have how i in is it its of on or our the this to was we what when where which who whom why will with you your".split(" "));

export function tokenize(s: string): string[] {
  const out: string[] = [];
  for (const raw of s.toLowerCase().split(/[^a-z0-9]+/)) {
    if (!raw || STOP.has(raw)) continue;
    out.push(raw.length > 4 && raw.endsWith("s") ? raw.slice(0, -1) : raw);
  }
  return out;
}

export interface Hit<T> {
  readonly item: T;
  readonly score: number;
}

export class Bm25<T extends { id: string; text: string }> {
  private readonly postings = new Map<string, Map<number, number>>();
  private readonly items: (T | undefined)[] = [];
  private readonly lens: number[] = [];
  private readonly slot = new Map<string, number>();
  private readonly terms: string[][] = [];
  private total = 0;
  private live = 0;

  constructor(private readonly k1 = 1.2, private readonly b = 0.75) {}

  upsert(item: T): void {
    const existing = this.slot.get(item.id);
    if (existing !== undefined) this.remove(existing);
    const i = existing ?? this.items.length;
    const toks = tokenize(item.text);
    const tf = new Map<string, number>();
    for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1);
    for (const [t, n] of tf) {
      let p = this.postings.get(t);
      if (!p) this.postings.set(t, (p = new Map()));
      p.set(i, n);
    }
    this.items[i] = item;
    this.lens[i] = toks.length;
    this.terms[i] = [...tf.keys()];
    this.slot.set(item.id, i);
    this.total += toks.length;
    this.live += 1;
  }

  private remove(i: number): void {
    for (const t of this.terms[i] ?? []) this.postings.get(t)?.delete(i);
    this.total -= this.lens[i] ?? 0;
    this.live -= 1;
    this.items[i] = undefined;
  }

  get size(): number {
    return this.live;
  }

  /** Top k items for the query. With `admit`, items it rejects are never scored at all. */
  search(query: string, k: number, admit?: (item: T) => boolean): Hit<T>[] {
    const avg = this.live ? this.total / this.live : 1;
    const scores = new Map<number, number>();
    for (const t of new Set(tokenize(query))) {
      const p = this.postings.get(t);
      if (!p || p.size === 0) continue;
      const idf = Math.log(1 + (this.live - p.size + 0.5) / (p.size + 0.5));
      for (const [i, tf] of p) {
        const item = this.items[i];
        if (!item || (admit && !admit(item))) continue;
        const len = this.lens[i] ?? 0;
        const s = (idf * tf * (this.k1 + 1)) / (tf + this.k1 * (1 - this.b + (this.b * len) / avg));
        scores.set(i, (scores.get(i) ?? 0) + s);
      }
    }
    return [...scores.entries()]
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .slice(0, k)
      .map(([i, score]) => ({ item: this.items[i] as T, score }));
  }
}
