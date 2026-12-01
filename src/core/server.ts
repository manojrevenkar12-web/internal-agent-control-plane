/**
 * HTTP service. Identity comes from the identity-aware proxy in front of it (x-person-id) or from Slack's signed
 * user id; the service never takes a person from the request body. Run: `npm run serve`.
 */

import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { pathToFileURL } from "node:url";
import { Agent, PLATFORM } from "./agent.js";
import { ClaudeClient, ExtractiveClient } from "./claude.js";
import { assess, type AppManifest, type GuardrailPolicy } from "./guardrails.js";
import { KnowledgeQueue } from "./knowledge.js";
import { Retriever } from "./retrieval.js";
import { blocks, questionFrom, type SlackEvent, verifySlack } from "./slack.js";
import type { Doc, ModelClient, Person, Response } from "./types.js";

export interface Deps {
  people: (Person & { slack?: string })[];
  docs: Doc[];
  model: ModelClient;
  policy: GuardrailPolicy;
  slackSecret?: string;
  postToSlack?: (channel: string, threadTs: string, blocks: unknown[]) => Promise<void>;
  today?: () => number;
}

async function body(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > 1_000_000) throw new Error("body too large");
    chunks.push(c as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function send(res: ServerResponse, status: number, data: unknown): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(data));
}

export function makeService(d: Deps) {
  const retriever = new Retriever(d.docs);
  let agent: Agent | null = null;
  const queue = new KnowledgeQueue((doc) => { retriever.upsert(doc); agent?.invalidate(doc.id); }, (id) => retriever.get(id));
  agent = new Agent(retriever, d.model, queue, PLATFORM);
  const byId = new Map(d.people.map((p) => [p.id, p]));
  const bySlack = new Map(d.people.filter((p) => p.slack).map((p) => [p.slack as string, p]));
  const today = d.today ?? (() => Math.floor(Date.now() / 86_400_000));
  let seq = 0;
  const ask = (asker: Person, text: string): Promise<Response> => (agent as Agent).ask({ id: `q${++seq}`, text, asker, day: today() });
  return { retriever, queue, agent, byId, bySlack, ask };
}

export function makeServer(d: Deps): Server {
  const svc = makeService(d);
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://local");
      const who = svc.byId.get(String(req.headers["x-person-id"] ?? ""));
      if (req.method === "GET" && url.pathname === "/health") return send(res, 200, { ok: true, model: d.model.name, docs: [...svc.retriever.all()].length });
      if (req.method === "POST" && url.pathname === "/slack/events") {
        const raw = await body(req);
        const ok = !!d.slackSecret && verifySlack(d.slackSecret, String(req.headers["x-slack-request-timestamp"] ?? ""), raw, String(req.headers["x-slack-signature"] ?? ""));
        if (!ok) return send(res, 401, { error: "bad signature" });
        const e = JSON.parse(raw) as SlackEvent;
        if (e.type === "url_verification") return send(res, 200, { challenge: e.challenge });
        send(res, 200, { ok: true }); // acknowledge within Slack's three seconds, answer in the thread afterwards
        const q = questionFrom(e);
        const person = q ? svc.bySlack.get(q.user) : undefined;
        if (q && person) {
          const r = await svc.ask(person, q.text);
          await d.postToSlack?.(q.channel, q.ts, blocks(r, (id) => `https://kb.internal/doc/${id}`));
        }
        return;
      }
      if (!who) return send(res, 401, { error: "unknown person: the identity proxy must set x-person-id" });
      if (req.method === "POST" && url.pathname === "/ask") {
        const { question } = JSON.parse(await body(req)) as { question?: string };
        if (!question) return send(res, 422, { error: "question is required" });
        return send(res, 200, await svc.ask(who, question));
      }
      if (req.method === "GET" && url.pathname === "/proposals") return send(res, 200, svc.queue.open().filter((p) => p.owner === who.id));
      const m = url.pathname.match(/^\/proposals\/(P\d+)$/);
      if (req.method === "POST" && m) {
        const p = svc.queue.open().find((x) => x.id === m[1]);
        if (!p) return send(res, 404, { error: "no open proposal" });
        if (p.owner !== who.id) return send(res, 403, { error: "only the document owner decides" });
        const { action } = JSON.parse(await body(req)) as { action?: string };
        if (action === "approve") return send(res, 200, { applied: !!svc.queue.apply(p.id, d.today?.() ?? 0) });
        if (action === "reject") return send(res, 200, { rejected: svc.queue.reject(p.id) });
        return send(res, 422, { error: "action must be approve or reject" });
      }
      if (req.method === "POST" && url.pathname === "/apps/assess") return send(res, 200, assess(JSON.parse(await body(req)) as AppManifest, d.policy));
      return send(res, 404, { error: "not found" });
    } catch (e) {
      return send(res, 400, { error: e instanceof Error ? e.message : String(e) });
    }
  });
}

function loadDeps(): Deps {
  const root = new URL("../../config/", import.meta.url);
  const data = JSON.parse(readFileSync(new URL(process.env.KNOWLEDGE_FILE ?? "sample.json", root), "utf8")) as { people: Deps["people"]; docs: Doc[] };
  const token = process.env.SLACK_BOT_TOKEN;
  return {
    ...data,
    model: process.env.ANTHROPIC_API_KEY ? new ClaudeClient() : new ExtractiveClient(),
    policy: JSON.parse(readFileSync(new URL("guardrails.json", root), "utf8")) as GuardrailPolicy,
    slackSecret: process.env.SLACK_SIGNING_SECRET,
    today: () => 0,
    postToSlack: token ? async (channel, ts, b) => {
      await fetch("https://slack.com/api/chat.postMessage", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ channel, thread_ts: ts, blocks: b, text: "Answer" }) });
    } : undefined,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const port = Number(process.env.PORT ?? 8740);
  makeServer(loadDeps()).listen(port, () => console.log(`control plane on :${port}`));
}
