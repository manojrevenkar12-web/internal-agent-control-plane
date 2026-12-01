import { createHmac, timingSafeEqual } from "node:crypto";
import type { Response } from "./types.js";

/** Slack request signing (v0): HMAC-SHA256 of "v0:{timestamp}:{raw body}", rejected if older than five minutes. */
export function verifySlack(secret: string, timestamp: string, rawBody: string, signature: string, nowSec = Math.floor(Date.now() / 1000)): boolean {
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > 300) return false;
  const mine = `v0=${createHmac("sha256", secret).update(`v0:${timestamp}:${rawBody}`).digest("hex")}`;
  const a = Buffer.from(mine), b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Slack Block Kit message for a response: the answer, its sources with owners, and any warnings. */
export function blocks(r: Response, docUrl: (id: string) => string): unknown[] {
  const out: unknown[] = [{ type: "section", text: { type: "mrkdwn", text: r.kind === "answer" ? (r.value ?? "") : r.text } }];
  if (r.citations.length) {
    out.push({ type: "context", elements: r.citations.map((c) => ({ type: "mrkdwn", text: `<${docUrl(c.docId)}|${c.title}> · owner <@${c.owner}>` })) });
  }
  if (r.flags.length) out.push({ type: "context", elements: [{ type: "mrkdwn", text: `:warning: ${r.flags.join("; ")}` }] });
  return out;
}

export interface SlackEvent {
  readonly type: string;
  readonly challenge?: string;
  readonly event?: { readonly type: string; readonly user?: string; readonly text?: string; readonly channel?: string; readonly ts?: string; readonly bot_id?: string };
}

/** The question in an app mention or DM, without the bot mention. Null for bots, edits and anything else. */
export function questionFrom(e: SlackEvent): { user: string; text: string; channel: string; ts: string } | null {
  const ev = e.event;
  if (!ev || ev.bot_id || !ev.user || !ev.text || !ev.channel || !ev.ts) return null;
  if (ev.type !== "app_mention" && ev.type !== "message") return null;
  const text = ev.text.replace(/<@[A-Z0-9]+>/g, "").trim();
  return text ? { user: ev.user, text, channel: ev.channel, ts: ev.ts } : null;
}
