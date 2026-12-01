/**
 * MCP server over stdio (JSON-RPC 2.0) so Claude, Claude Code or any MCP client can use the knowledge plane.
 * The session is bound to one person when the integration launches it (MCP_PERSON_ID); tools never accept a person
 * as an argument, so a prompt cannot ask for someone else's access.
 */

import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { assess, type AppManifest, type GuardrailPolicy } from "./guardrails.js";
import { Retriever } from "./retrieval.js";
import type { Doc, Person } from "./types.js";

export const TOOLS = [
  { name: "search_knowledge", description: "Search company knowledge you are allowed to read. Returns passages with title, owner and last-edit day.",
    inputSchema: { type: "object", properties: { query: { type: "string" }, k: { type: "number" } }, required: ["query"] } },
  { name: "assess_app", description: "Score an internal app manifest and return its guardrail tier and required controls.",
    inputSchema: { type: "object", properties: { manifest: { type: "object" } }, required: ["manifest"] } },
];

interface Rpc { jsonrpc: "2.0"; id?: number | string; method: string; params?: Record<string, unknown> }

export function handler(person: Person, docs: Doc[], policy: GuardrailPolicy) {
  const retriever = new Retriever(docs);
  return (msg: Rpc): unknown => {
    const ok = (result: unknown) => ({ jsonrpc: "2.0", id: msg.id, result });
    const err = (code: number, message: string) => ({ jsonrpc: "2.0", id: msg.id, error: { code, message } });
    switch (msg.method) {
      case "initialize": return ok({ protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "internal-agent-control-plane", version: "0.1.0" } });
      case "notifications/initialized": return null;
      case "tools/list": return ok({ tools: TOOLS });
      case "tools/call": {
        const name = msg.params?.name;
        const args = (msg.params?.arguments ?? {}) as Record<string, unknown>;
        if ("person" in args || "person_id" in args) return err(-32602, "identity comes from the session, not from arguments");
        if (name === "search_knowledge") {
          const k = Math.min(10, Math.max(1, Number(args.k ?? 5)));
          const { passages } = retriever.search(person, String(args.query ?? ""), k, "prefilter");
          const items = passages.map((p) => ({ id: p.doc.id, title: p.doc.title, owner: p.doc.owner, edited_day: p.doc.updated, text: p.doc.text }));
          return ok({ content: [{ type: "text", text: JSON.stringify(items) }] });
        }
        if (name === "assess_app") return ok({ content: [{ type: "text", text: JSON.stringify(assess(args.manifest as AppManifest, policy)) }] });
        return err(-32601, `unknown tool ${String(name)}`);
      }
      default: return msg.id === undefined ? null : err(-32601, `unknown method ${msg.method}`);
    }
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const root = new URL("../../config/", import.meta.url);
  const data = JSON.parse(readFileSync(new URL(process.env.KNOWLEDGE_FILE ?? "sample.json", root), "utf8")) as { people: Person[]; docs: Doc[] };
  const person = data.people.find((p) => p.id === process.env.MCP_PERSON_ID);
  if (!person) throw new Error("MCP_PERSON_ID must name a person in the directory");
  const handle = handler(person, data.docs, JSON.parse(readFileSync(new URL("guardrails.json", root), "utf8")) as GuardrailPolicy);
  createInterface({ input: process.stdin }).on("line", (line) => {
    const out = handle(JSON.parse(line) as Rpc);
    if (out) process.stdout.write(`${JSON.stringify(out)}\n`);
  });
}
