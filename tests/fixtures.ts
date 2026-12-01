import { readFileSync } from "node:fs";
import type { GuardrailPolicy } from "../src/core/guardrails.js";
import type { AnswerRequest, Doc, ModelAnswer, ModelClient, Person } from "../src/core/types.js";

export const SAMPLE = JSON.parse(readFileSync(new URL("../config/sample.json", import.meta.url), "utf8")) as { people: (Person & { slack: string })[]; docs: Doc[] };
export const POLICY = JSON.parse(readFileSync(new URL("../config/guardrails.json", import.meta.url), "utf8")) as GuardrailPolicy;
export const person = (id: string): Person => SAMPLE.people.find((p) => p.id === id) as Person;

/** A scripted model: answers with `value`, citing the first passage that contains it, and reports what each passage says. */
export class FakeModel implements ModelClient {
  readonly name = "fake";
  calls = 0;
  constructor(private readonly value: string | null, private readonly citeAnyway?: string) {}
  async answer(req: AnswerRequest): Promise<ModelAnswer> {
    this.calls++;
    const extracted: Record<string, string> = {};
    for (const p of req.passages) {
      const m = p.doc.text.match(/penetration test vendor is ([A-Z][\w ]+?)\./);
      if (m?.[1]) extracted[p.doc.id] = m[1];
    }
    if (this.value === null) return { value: null, citations: [], extracted, usd: 0 };
    const cite = this.citeAnyway ?? req.passages.find((p) => p.doc.text.includes(this.value as string))?.doc.id ?? req.passages[0]?.doc.id;
    return { value: this.value, citations: cite ? [cite] : [], extracted, usd: 0.001 };
  }
}
