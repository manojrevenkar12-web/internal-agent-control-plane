/**
 * Guardrails that scale with how much damage an internal app could do. A builder declares what the app touches; the
 * platform also reads which APIs the code calls, takes the riskier of the two, scores it and sets the controls.
 */

export type DataClass = "public" | "internal" | "confidential" | "client";
export type Writes = "none" | "internal" | "external";

export interface Capabilities {
  readonly data: DataClass;
  readonly writes: Writes;
  readonly egress: boolean; // sends data outside the company
  readonly users: number;
}

export interface AppManifest {
  readonly id: string;
  readonly name: string;
  readonly owner: string;
  readonly declared: Capabilities;
  readonly apis: readonly string[];
}

export interface Tier {
  readonly name: string;
  readonly min: number;
  readonly controls: readonly string[];
  readonly reviewDays: number;
}

export interface GuardrailPolicy {
  readonly apis: Readonly<Record<string, Partial<Capabilities>>>;
  readonly weights: {
    readonly data: Readonly<Record<DataClass, number>>;
    readonly writes: Readonly<Record<Writes, number>>;
    readonly egress: number;
    readonly perDecadeUsers: number;
  };
  readonly tiers: readonly Tier[]; // ascending by min
}

export interface Assessment {
  readonly app: string;
  readonly score: number;
  readonly tier: string;
  readonly controls: readonly string[];
  readonly reviewDays: number;
  readonly effective: Capabilities;
  readonly mismatches: readonly string[]; // what the code does that the builder did not declare
}

const DATA: DataClass[] = ["public", "internal", "confidential", "client"];
const WRITES: Writes[] = ["none", "internal", "external"];
const maxOf = <T>(order: T[], a: T, b: T): T => (order.indexOf(a) >= order.indexOf(b) ? a : b);

export function detect(m: AppManifest, p: GuardrailPolicy): Capabilities {
  let c: Capabilities = { data: "public", writes: "none", egress: false, users: m.declared.users };
  for (const api of m.apis) {
    const x = p.apis[api];
    if (!x) continue;
    c = { data: maxOf(DATA, c.data, x.data ?? "public"), writes: maxOf(WRITES, c.writes, x.writes ?? "none"), egress: c.egress || !!x.egress, users: c.users };
  }
  return c;
}

export function assess(m: AppManifest, p: GuardrailPolicy, useDetection = true): Assessment {
  const d = m.declared;
  const found = useDetection ? detect(m, p) : d;
  const eff: Capabilities = {
    data: maxOf(DATA, d.data, found.data), writes: maxOf(WRITES, d.writes, found.writes), egress: d.egress || found.egress, users: d.users,
  };
  const mismatches: string[] = [];
  if (eff.data !== d.data) mismatches.push(`reads ${eff.data} data, declared ${d.data}`);
  if (eff.writes !== d.writes) mismatches.push(`writes ${eff.writes}, declared ${d.writes}`);
  if (eff.egress && !d.egress) mismatches.push("sends data outside, declared it does not");
  const w = p.weights;
  const score = w.data[eff.data] + w.writes[eff.writes] + (eff.egress ? w.egress : 0) + w.perDecadeUsers * Math.log10(Math.max(1, eff.users));
  let tier = p.tiers[0] as Tier;
  for (const t of p.tiers) if (score >= t.min) tier = t;
  return { app: m.id, score: Math.round(score * 100) / 100, tier: tier.name, controls: tier.controls, reviewDays: tier.reviewDays, effective: eff, mismatches };
}
