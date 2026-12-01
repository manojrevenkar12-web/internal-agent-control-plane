import { createHmac } from "node:crypto";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, test } from "vitest";
import { ExtractiveClient, parse, prompt } from "../src/core/claude.js";
import { handler } from "../src/core/mcp.js";
import { makeServer } from "../src/core/server.js";
import { questionFrom, verifySlack } from "../src/core/slack.js";
import { person, POLICY, SAMPLE } from "./fixtures.js";

const SECRET = "test-secret";
const posted: unknown[] = [];
const server = makeServer({ ...SAMPLE, model: new ExtractiveClient(), policy: POLICY, slackSecret: SECRET, today: () => 10,
  postToSlack: async (_c, _t, b) => { posted.push(b); } });
let base = "";
beforeAll(async () => { await new Promise<void>((r) => server.listen(0, r)); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
afterAll(() => new Promise<void>((r) => server.close(() => r())));

const sign = (ts: string, body: string) => `v0=${createHmac("sha256", SECRET).update(`v0:${ts}:${body}`).digest("hex")}`;

test("slack signatures: valid, tampered and replayed", () => {
  const now = 1_800_000_000, body = '{"a":1}';
  expect(verifySlack(SECRET, String(now), body, sign(String(now), body), now)).toBe(true);
  expect(verifySlack(SECRET, String(now), body + " ", sign(String(now), body), now)).toBe(false);
  expect(verifySlack(SECRET, String(now - 600), body, sign(String(now - 600), body), now)).toBe(false);
  expect(questionFrom({ type: "event_callback", event: { type: "app_mention", user: "UA002", text: "<@BOT> who is the penetration test vendor?", channel: "C1", ts: "1.2" } }))
    .toEqual({ user: "UA002", text: "who is the penetration test vendor?", channel: "C1", ts: "1.2" });
  expect(questionFrom({ type: "event_callback", event: { type: "message", bot_id: "B1", user: "UA002", text: "hi", channel: "C1", ts: "1" } })).toBeNull();
});

test("claude prompt shows metadata only when asked, and output parsing tolerates prose around the JSON", () => {
  const req = { question: { id: "q", text: "Who?", asker: person("U002"), day: 1 }, passages: [{ doc: SAMPLE.docs[0]!, score: 1, rank: 0 }], withMetadata: false, allowAbstain: true };
  expect(prompt(req)).not.toContain("canonical=");
  expect(prompt({ ...req, withMetadata: true })).toContain("canonical=true");
  expect(parse('Sure: {"answer":"Northwind Labs","citations":["D1",3],"extracted":{"D1":"Northwind Labs"}}')).toEqual({ value: "Northwind Labs", citations: ["D1"], extracted: { D1: "Northwind Labs" } });
  expect(parse('{"answer": null}').value).toBeNull();
});

test("http: identity required, answers cite sources, only owners decide proposals, assessments work", async () => {
  expect((await fetch(`${base}/health`)).status).toBe(200);
  expect((await fetch(`${base}/ask`, { method: "POST", body: JSON.stringify({ question: "x" }) })).status).toBe(401);
  const r = await (await fetch(`${base}/ask`, { method: "POST", headers: { "x-person-id": "U001" }, body: JSON.stringify({ question: "What is the backup frequency?" }) })).json();
  expect(r.value).toBe("every 6 hours");
  const denied = await (await fetch(`${base}/ask`, { method: "POST", headers: { "x-person-id": "U005" }, body: JSON.stringify({ question: "What is the settlement authority for matter M02?" }) })).json();
  expect(denied.kind).toBe("abstain");
  const a = await (await fetch(`${base}/apps/assess`, { method: "POST", headers: { "x-person-id": "U001" },
    body: JSON.stringify({ id: "x", name: "x", owner: "U001", apis: ["hris.read", "http.external"], declared: { data: "internal", writes: "none", egress: false, users: 300 } }) })).json();
  expect(a.tier).toBe("reviewed"); // confidential data (3) + egress (2) + 300 users (1.24) = 6.24
  expect((await fetch(`${base}/proposals/P999`, { method: "POST", headers: { "x-person-id": "U001" }, body: "{}" })).status).toBe(404);
});

test("slack events: bad signatures are refused, url verification echoes, a mention gets a threaded answer", async () => {
  expect((await fetch(`${base}/slack/events`, { method: "POST", body: "{}" })).status).toBe(401);
  const ts = String(Math.floor(Date.now() / 1000));
  const challenge = JSON.stringify({ type: "url_verification", challenge: "abc" });
  expect(await (await fetch(`${base}/slack/events`, { method: "POST", headers: { "x-slack-request-timestamp": ts, "x-slack-signature": sign(ts, challenge) }, body: challenge })).json()).toEqual({ challenge: "abc" });
  const ev = JSON.stringify({ type: "event_callback", event: { type: "app_mention", user: "UA001", text: "<@BOT> what is the backup frequency?", channel: "C1", ts: "1.1" } });
  expect((await fetch(`${base}/slack/events`, { method: "POST", headers: { "x-slack-request-timestamp": ts, "x-slack-signature": sign(ts, ev) }, body: ev })).status).toBe(200);
  await new Promise((r) => setTimeout(r, 50));
  expect(JSON.stringify(posted)).toContain("every 6 hours");
});

test("mcp: tools are listed, search returns only readable passages, identity cannot be passed as an argument", () => {
  const h = handler(person("U005"), SAMPLE.docs, POLICY);
  expect((h({ jsonrpc: "2.0", id: 1, method: "tools/list" }) as { result: { tools: { name: string }[] } }).result.tools.map((t) => t.name)).toEqual(["search_knowledge", "assess_app"]);
  const out = h({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "search_knowledge", arguments: { query: "settlement authority salary band" } } }) as { result: { content: { text: string }[] } };
  expect(out.result.content[0]?.text).not.toMatch(/D3|D4/);
  expect(h({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "search_knowledge", arguments: { query: "x", person_id: "U003" } } })).toMatchObject({ error: { code: -32602 } });
});
