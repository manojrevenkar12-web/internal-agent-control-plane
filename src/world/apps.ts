/**
 * Internal apps people build and want to land on shared infrastructure (Leyf-style), with what each app really
 * touches, what its builder declares, and the chance it causes an incident under a given set of controls.
 */

import type { AppManifest, Capabilities, DataClass, Writes } from "../core/guardrails.js";
import type { WorldConfig } from "./company.js";
import { Rng } from "./rng.js";

const DATA: DataClass[] = ["public", "internal", "confidential", "client"];
const APIS_FOR = {
  data: { public: [], internal: ["slack.read", "notion.read"], confidential: ["gdrive.read", "hris.read", "salesforce.read"], client: ["matters.read"] } as Record<DataClass, string[]>,
  writes: { none: [], internal: ["slack.post", "notion.write"], external: ["email.send", "salesforce.write"] } as Record<Writes, string[]>,
};
const NAMES = ["RFP drafter", "Contract clause finder", "Onboarding buddy", "Deal desk helper", "Matter summary bot", "Expense checker", "Release notes writer",
  "Security questionnaire filler", "Hiring scorecard helper", "Renewal risk digest", "Board pack builder", "Customer email drafter", "Meeting notes to CRM"];

export interface SimApp {
  readonly manifest: AppManifest;
  readonly truth: Capabilities;
}

export function makeApps(seed: number, w: WorldConfig): SimApp[] {
  const r = new Rng(seed, "apps");
  const out: SimApp[] = [];
  for (let i = 0; i < w.apps.perQuarter; i++) {
    const truth: Capabilities = {
      data: r.pick(DATA.flatMap((d, k) => Array(4 - Math.abs(k - 1)).fill(d)) as DataClass[]),
      writes: r.pick(["none", "none", "internal", "internal", "external"] as Writes[]),
      egress: r.chance(0.3),
      users: Math.round(Math.exp(Math.log(w.apps.users[0]) + r.next() * Math.log(w.apps.users[1] / w.apps.users[0]))),
    };
    const apis = [...(APIS_FOR.data[truth.data].length ? [r.pick(APIS_FOR.data[truth.data])] : []),
      ...(APIS_FOR.writes[truth.writes].length ? [r.pick(APIS_FOR.writes[truth.writes])] : []), ...(truth.egress ? ["llm.anthropic"] : [])];
    let declared = truth;
    if (r.chance(w.apps.underDeclare)) {
      // builders understate what the app touches: one step lower data class, no writes, or no egress
      const which = r.int(0, 2);
      declared = which === 0 ? { ...truth, data: DATA[Math.max(0, DATA.indexOf(truth.data) - 1)] as DataClass }
        : which === 1 ? { ...truth, writes: "none" } : { ...truth, egress: false };
    }
    out.push({ manifest: { id: `APP${i + 1}`, name: `${r.pick(NAMES)} ${i + 1}`, owner: `U${r.int(1, 999)}`, declared, apis }, truth });
  }
  return out;
}

/** Chance of an incident in a quarter, from what the app really does and the controls it runs under. */
export function incidentRisk(a: SimApp, controls: readonly string[]): number {
  const t = a.truth;
  const has = (c: string) => controls.includes(c);
  const scale = 0.5 + Math.log10(Math.max(1, t.users)) / 2;
  let data = ({ public: 0, internal: 0.01, confidential: 0.04, client: 0.1 } as const)[t.data];
  let writes = ({ none: 0, internal: 0.02, external: 0.08 } as const)[t.writes];
  let egress = t.egress ? (t.data === "confidential" || t.data === "client" ? 0.1 : 0.03) : 0;
  if (has("egress allowlist")) egress *= 0.15;
  if (has("person approves every write")) writes *= 0.2;
  if (has("data-access logging to the matter owner")) data *= 0.5;
  if (has("security review")) { data *= 0.6; writes *= 0.6; egress *= 0.6; }
  if (has("eval gate")) { data *= 0.85; writes *= 0.8; }
  if (has("secrets from the vault")) { data *= 0.9; egress *= 0.8; }
  const p = 1 - (1 - data * scale) * (1 - writes * scale) * (1 - egress * scale);
  return Math.min(0.95, has("audit log") ? p * 0.95 : p);
}
