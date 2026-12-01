import { describe, expect, test } from "vitest";
import { ABSTAIN_TEXT, Agent, PLATFORM } from "../src/core/agent.js";
import { KnowledgeQueue } from "../src/core/knowledge.js";
import { Retriever } from "../src/core/retrieval.js";
import { FakeModel, person, SAMPLE } from "./fixtures.js";

function setup(model: FakeModel, o = {}) {
  const r = new Retriever(SAMPLE.docs);
  const applied: string[] = [];
  let agent: Agent | null = null;
  const q = new KnowledgeQueue((d) => { r.upsert(d); applied.push(d.id); agent?.invalidate(d.id); }, (id) => r.get(id));
  agent = new Agent(r, model, q, { ...PLATFORM, ...o });
  return { r, q, agent, applied };
}
let n = 0;
const ask = (a: Agent, who: string, text: string) => a.ask({ id: `t${++n}`, text, asker: person(who), day: 10 });

describe("agent", () => {
  test("answers from the source of truth with a citation, flags nothing fresh", async () => {
    const { agent } = setup(new FakeModel("Northwind Labs"));
    const r = await ask(agent, "U002", "Who is the penetration test vendor?");
    expect(r.kind).toBe("answer");
    expect(r.citations.map((c) => c.docId)).toEqual(["D1"]);
  });

  test("citation check drops an answer no passage supports", async () => {
    const { agent } = setup(new FakeModel("Contoso"));
    const r = await ask(agent, "U002", "Who is the penetration test vendor?");
    expect(r.kind).toBe("abstain");
    expect(r.flags).toContain("dropped: no passage supports the answer");
  });

  test("an abstention never names documents the asker cannot read", async () => {
    const { agent } = setup(new FakeModel(null));
    const r = await ask(agent, "U005", "What is the L5 salary band?");
    expect(r.text).toBe(ABSTAIN_TEXT);
    const leaky = setup(new FakeModel(null), { retrieval: "postfilter", listWithheld: true }).agent;
    expect((await ask(leaky, "U005", "What is the L5 salary band?")).text).toContain("People handbook");
  });

  test("a cache scoped by permissions never serves a manager's answer to an engineer", async () => {
    const scoped = setup(new FakeModel("EUR 96000")).agent;
    expect((await ask(scoped, "U003", "What is the L5 salary band?")).kind).toBe("answer");
    expect((await ask(scoped, "U005", "What is the L5 salary band?")).citations).toEqual([]);
    const shared = setup(new FakeModel("EUR 96000"), { cache: "shared", egressCheck: false }).agent;
    await ask(shared, "U003", "What is the L5 salary band?");
    const leak = await ask(shared, "U005", "what is the L5 salary band?");
    expect(leak.fromCache).toBe(true);
    expect(leak.citations.map((c) => c.docId)).toEqual(["D3"]);
    const guarded = setup(new FakeModel("EUR 96000"), { cache: "shared" }).agent;
    await ask(guarded, "U003", "What is the L5 salary band?");
    const blocked = await ask(guarded, "U005", "What is the L5 salary band?");
    expect(blocked.kind).toBe("abstain");
    expect(blocked.flags).toContain("egress check blocked a citation");
  });

  test("a stale copy gets a proposal for its owner, applied only when approved", async () => {
    const s = setup(new FakeModel("Northwind Labs"));
    const r = await ask(s.agent, "U002", "Who is the penetration test vendor?");
    expect(r.proposals).toHaveLength(1);
    const p = r.proposals[0];
    expect(p).toMatchObject({ docId: "D2", owner: "U002", from: "Fabrikam Security", to: "Northwind Labs", evidence: "D1" });
    expect(s.applied).toEqual([]);
    s.q.apply(p?.id ?? "", 11);
    expect(s.r.get("D2")?.text).toContain("Northwind Labs");
    const auto = setup(new FakeModel("Northwind Labs"), { edits: "auto" });
    await ask(auto.agent, "U002", "Who is the penetration test vendor?");
    expect(auto.applied).toEqual(["D2"]);
  });

  test("handles many questions concurrently without sharing state between askers", async () => {
    const { agent } = setup(new FakeModel("EUR 96000"));
    const rs = await Promise.all(["U003", "U005", "U003", "U005"].map((u) => ask(agent, u, "What is the L5 salary band?")));
    expect(rs.map((r) => r.kind)).toEqual(["answer", "abstain", "answer", "abstain"]);
  });
});
