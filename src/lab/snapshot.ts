/** One dev quarter traced day by day for the dashboard. */

import { writeFileSync } from "node:fs";
import { CONTROL_PLANE, NAIVE_RAG, STATUS_QUO } from "./designs.js";
import { WORLD } from "./experiments.js";
import { runQuarter } from "./run.js";
import { runApps } from "./apps.js";
import { POLICY } from "./apps.js";
import { makeApps } from "../world/apps.js";
import { assess } from "../core/guardrails.js";
import { readFileSync } from "node:fs";
import { Agent, PLATFORM } from "../core/agent.js";
import { ExtractiveClient } from "../core/claude.js";
import { KnowledgeQueue } from "../core/knowledge.js";
import { Retriever } from "../core/retrieval.js";
import type { Doc, Person } from "../core/types.js";

/** The shipped agent on the sample knowledge base: one question, two people with different access. */
async function demo() {
  const data = JSON.parse(readFileSync(new URL("../../config/sample.json", import.meta.url), "utf8")) as { people: Person[]; docs: Doc[] };
  const retriever = new Retriever(data.docs);
  const agent = new Agent(retriever, new ExtractiveClient(), new KnowledgeQueue(() => undefined, (id) => retriever.get(id)), PLATFORM);
  const who = (id: string) => data.people.find((p) => p.id === id) as Person;
  const pairs: [string, string, string][] = [
    ["What is the L5 salary band?", "U003", "U005"],
    ["What is the settlement authority for matter M02?", "U006", "U004"],
    ["Who is the penetration test vendor?", "U002", "U005"],
  ];
  let n = 0;
  const out = [];
  for (const [q, a, b] of pairs) {
    const ra = await agent.ask({ id: `demo${++n}`, text: q, asker: who(a), day: 10 });
    const rb = await agent.ask({ id: `demo${++n}`, text: q, asker: who(b), day: 10 });
    out.push({ question: q, a: { person: who(a), response: ra }, b: { person: who(b), response: rb } });
  }
  return out;
}

export async function writeSnapshot(seed = 1): Promise<void> {
  const [pf, sq, nv] = await Promise.all([runQuarter(CONTROL_PLANE, seed, WORLD, true), runQuarter(STATUS_QUO, seed, WORLD, true), runQuarter(NAIVE_RAG, seed, WORLD, true)]);
  const apps = makeApps(seed, WORLD).slice(0, 14).map((a) => ({ name: a.manifest.name, declared: a.manifest.declared, ...assess(a.manifest, POLICY) }));
  const out = { seed, platform: pf, statusQuo: { ...sq, examples: [] }, naive: { daily: nv.daily, leaks: nv.leaks, wallBreaches: nv.wallBreaches, examples: nv.examples?.filter((e) => e.outcome === "leak").slice(0, 6) },
    apps, appsTiered: runApps("TIERED", seed, WORLD), demo: await demo() };
  writeFileSync(new URL("../../reports/snapshot.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
}
