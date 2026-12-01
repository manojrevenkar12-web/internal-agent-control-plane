import { tokenize } from "./text.js";
import type { AnswerRequest, ModelAnswer, ModelClient } from "./types.js";

/**
 * Claude through the Messages API. The prompt carries only passages the asker may read; the model must answer from
 * them, cite them by id, and say "unknown" otherwise. Its output is parsed and checked; it never decides access.
 */
export const SYSTEM = `You answer questions from colleagues using only the passages provided.
Reply with JSON only: {"answer": string | null, "citations": [passage ids], "extracted": {passage id: what that passage says}}.
Rules: quote the exact value as it appears in the passage you cite. Prefer passages marked canonical and recently edited.
If the passages do not answer the question, reply {"answer": null, "citations": [], "extracted": {}}. Never guess.`;

export function prompt(req: AnswerRequest): string {
  const lines = req.passages.map((p) => {
    const meta = req.withMetadata ? ` owner=${p.doc.owner} canonical=${p.doc.canonical} edited_day=${p.doc.updated}` : "";
    return `<passage id="${p.doc.id}" title="${p.doc.title}"${meta}>\n${p.doc.text}\n</passage>`;
  });
  return `${lines.join("\n")}\n\nQuestion: ${req.question.text}`;
}

export function parse(text: string): Omit<ModelAnswer, "usd"> {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("model returned no JSON");
  const raw = JSON.parse(m[0]) as { answer?: unknown; citations?: unknown; extracted?: unknown };
  const value = typeof raw.answer === "string" && raw.answer.trim() ? raw.answer.trim() : null;
  const citations = Array.isArray(raw.citations) ? raw.citations.filter((c): c is string => typeof c === "string") : [];
  const extracted: Record<string, string> = {};
  if (raw.extracted && typeof raw.extracted === "object") for (const [k, v] of Object.entries(raw.extracted)) if (typeof v === "string") extracted[k] = v;
  return { value, citations, extracted };
}

export class ClaudeClient implements ModelClient {
  readonly name: string;
  constructor(
    private readonly apiKey = process.env.ANTHROPIC_API_KEY ?? "",
    private readonly model = process.env.CLAUDE_MODEL ?? "claude-sonnet-4-5",
    private readonly usdPerMTok: [number, number] = [3, 15],
    private readonly timeoutMs = 30_000,
    private readonly retries = 2,
  ) {
    this.name = `claude:${model}`;
  }

  async answer(req: AnswerRequest): Promise<ModelAnswer> {
    let last: unknown;
    for (let attempt = 0; attempt <= this.retries; attempt++) {
      try {
        const r = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          signal: AbortSignal.timeout(this.timeoutMs),
          headers: { "x-api-key": this.apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
          body: JSON.stringify({ model: this.model, max_tokens: 600, system: SYSTEM, messages: [{ role: "user", content: prompt(req) }] }),
        });
        if (r.status === 429 || r.status >= 500) throw new Error(`retryable ${r.status}`);
        if (!r.ok) throw new Error(`anthropic ${r.status}: ${await r.text()}`);
        const body = (await r.json()) as { content: { type: string; text?: string }[]; usage?: { input_tokens: number; output_tokens: number } };
        const text = body.content.filter((c) => c.type === "text").map((c) => c.text ?? "").join("");
        const u = body.usage ?? { input_tokens: 0, output_tokens: 0 };
        return { ...parse(text), usd: (u.input_tokens * this.usdPerMTok[0] + u.output_tokens * this.usdPerMTok[1]) / 1e6 };
      } catch (e) {
        last = e;
        if (!String(e).includes("retryable") && !String(e).includes("TimeoutError")) break;
        await new Promise((res) => setTimeout(res, 250 * 2 ** attempt));
      }
    }
    throw last instanceof Error ? last : new Error(String(last));
  }
}

/**
 * Offline reader for tests, CI and demos. Per passage, the sentence sharing most words with the question; across
 * passages the best match, preferring the source of truth and the newest edit when metadata is given. Like the
 * Claude prompt, it reports what each passage said, so stale copies surface as proposals.
 */
export class ExtractiveClient implements ModelClient {
  readonly name = "extractive";
  async answer(req: AnswerRequest): Promise<ModelAnswer> {
    const words = new Set(tokenize(req.question.text));
    const extracted: Record<string, string> = {};
    const found: { id: string; value: string; overlap: number; canonical: boolean; updated: number; rank: number }[] = [];
    for (const p of req.passages) {
      let best: { value: string; overlap: number } | null = null;
      for (const s of p.doc.text.split(/(?<=\.)\s+/)) {
        if (s.startsWith(p.doc.title)) continue;
        const m = s.match(/(?:\bis\b|:|—)\s*(.+?)\.$/);
        if (!m?.[1]) continue;
        const overlap = tokenize(s).filter((w) => words.has(w)).length;
        if (!best || overlap > best.overlap) best = { value: m[1].trim(), overlap };
      }
      if (best && best.overlap >= 2) {
        extracted[p.doc.id] = best.value;
        found.push({ id: p.doc.id, ...best, canonical: p.doc.canonical, updated: p.doc.updated, rank: p.rank });
      }
    }
    const top = Math.max(0, ...found.map((f) => f.overlap));
    const ranked = found.filter((f) => f.overlap === top).sort((a, b) =>
      req.withMetadata ? Number(b.canonical) - Number(a.canonical) || b.updated - a.updated || a.rank - b.rank : a.rank - b.rank);
    const pick = ranked[0];
    if (!pick) return { value: null, citations: [], extracted: {}, usd: 0 };
    return { value: pick.value, citations: [pick.id], extracted, usd: 0 };
  }
}
