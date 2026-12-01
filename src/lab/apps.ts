import { readFileSync } from "node:fs";
import { assess, type GuardrailPolicy } from "../core/guardrails.js";
import { incidentRisk, makeApps } from "../world/apps.js";
import type { WorldConfig } from "../world/company.js";
import { Rng } from "../world/rng.js";

export const POLICY: GuardrailPolicy = JSON.parse(readFileSync(new URL("../../config/guardrails.json", import.meta.url), "utf8"));

export const APP_DESIGNS = ["LIGHT", "STRICT", "TIERED_DECLARED", "TIERED"] as const;
export type AppDesign = (typeof APP_DESIGNS)[number];
export const APP_LABELS: Record<AppDesign, string> = {
  LIGHT: "Same light controls for every app", STRICT: "Full security review for every app", TIERED_DECLARED: "Tiers from what builders declare",
  TIERED: "Tiers from what the code calls (control plane)",
};

export interface AppResult {
  apps: number;
  incidents: number; // sampled, same draws for every design
  expectedIncidents: number;
  medianDaysToLaunch: number;
  reviewDays: number;
  underTiered: number; // apps that got a lower tier than their true capabilities deserve
  byTier: Record<string, number>;
}

export function runApps(design: AppDesign, seed: number, w: WorldConfig): AppResult {
  const apps = makeApps(seed, w);
  const tiers = POLICY.tiers;
  const top = tiers[tiers.length - 1];
  const bottom = tiers[0];
  if (!top || !bottom) throw new Error("no tiers");
  let incidents = 0, expected = 0, reviewDays = 0, under = 0;
  const days: number[] = [];
  const byTier: Record<string, number> = {};
  for (const a of apps) {
    const truthTier = assess({ ...a.manifest, declared: a.truth }, POLICY, false);
    let tier = design === "LIGHT" ? bottom : design === "STRICT" ? top : undefined;
    let controls = tier?.controls ?? [];
    let rd = tier?.reviewDays ?? 0;
    let name = tier?.name ?? "";
    if (!tier) {
      const x = assess(a.manifest, POLICY, design === "TIERED");
      controls = x.controls; rd = x.reviewDays; name = x.tier;
      if (tiers.findIndex((t) => t.name === x.tier) < tiers.findIndex((t) => t.name === truthTier.tier)) under++;
    }
    byTier[name] = (byTier[name] ?? 0) + 1;
    const p = incidentRisk(a, controls);
    expected += p;
    if (new Rng(seed, "incident", a.manifest.id).chance(p)) incidents++;
    reviewDays += rd;
    days.push(rd + new Rng(seed, "build", a.manifest.id).int(1, 4));
  }
  days.sort((x, y) => x - y);
  return { apps: apps.length, incidents, expectedIncidents: expected, medianDaysToLaunch: days[Math.floor(days.length / 2)] ?? 0, reviewDays, underTiered: under, byTier };
}
