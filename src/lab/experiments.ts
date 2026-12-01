import { readFileSync } from "node:fs";
import type { WorldConfig } from "../world/company.js";
import { APP_DESIGNS, type AppResult, runApps } from "./apps.js";
import { DESIGNS } from "./designs.js";
import { runGate } from "./gate.js";
import { type QuarterResult, runQuarter } from "./run.js";

export const WORLD: WorldConfig = JSON.parse(readFileSync(new URL("../../config/world.json", import.meta.url), "utf8"));

const KEYS = ["questions", "answerable", "answeredRight", "rightSameDay", "stale", "wrong", "missed", "correctAbstain", "leaks", "leakedAnswers", "exposed", "wallBreaches",
  "existenceLeaks", "smeHoursPerWeek", "questionnaireHoursPerWeek", "questionnaireWrongSent", "questionnaireQuestions", "copiesFixed", "badEdits", "proposals",
  "modelUsd", "cacheHits", "staleCopiesEnd", "totalHoursPerWeek"] as const;
type Key = (typeof KEYS)[number];

function mean(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
}

/** Mean of a − b over quarters with a paired bootstrap 95% interval (deterministic resampling). */
export function pairedCi(a: number[], b: number[], n = 4000): [number, number, number] {
  const d = a.map((x, i) => x - (b[i] ?? 0));
  let s = 7;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const boots: number[] = [];
  for (let k = 0; k < n; k++) boots.push(mean(d.map(() => d[Math.floor(rnd() * d.length)] as number)));
  boots.sort((x, y) => x - y);
  return [mean(d), boots[Math.floor(0.025 * n)] as number, boots[Math.floor(0.975 * n)] as number];
}

export async function runSplit(split: "dev" | "heldout") {
  const seeds = WORLD.seeds[split];
  const per: Record<string, QuarterResult[]> = {};
  for (const d of DESIGNS) per[d.name] = [];
  for (const seed of seeds) for (const d of DESIGNS) per[d.name]?.push(await runQuarter(d, seed, WORLD));
  const rate = (r: QuarterResult) => r.answeredRight / Math.max(1, r.answerable);
  const meanOf = (name: string) => {
    const rs = per[name] ?? [];
    const m = Object.fromEntries(KEYS.map((k: Key) => [k, mean(rs.map((r) => r[k] as number))])) as Record<Key, number>;
    return { ...m, rightRate: mean(rs.map(rate)), sameDayRate: mean(rs.map((r) => r.rightSameDay / Math.max(1, r.answerable))),
      leakRate: mean(rs.map((r) => r.exposed / r.questions)) };
  };
  const means = Object.fromEntries(DESIGNS.map((d) => [d.name, meanOf(d.name)]));
  const pf = per.PLATFORM ?? [];
  const vs = Object.fromEntries(DESIGNS.filter((d) => d.name !== "PLATFORM").map((d) => {
    const xs = per[d.name] ?? [];
    return [d.name, { rightRate: pairedCi(xs.map(rate), pf.map(rate)), stale: pairedCi(xs.map((r) => r.stale), pf.map((r) => r.stale)),
      wrong: pairedCi(xs.map((r) => r.wrong), pf.map((r) => r.wrong)) }];
  }));
  const apps: Record<string, { incidents: number; expected: number; reviewDays: number; median: number; underTiered: number }> = {};
  const appRuns: Record<string, AppResult[]> = {};
  for (const d of APP_DESIGNS) appRuns[d] = seeds.map((s) => runApps(d, s, WORLD));
  for (const d of APP_DESIGNS) {
    const rs = appRuns[d] ?? [];
    apps[d] = { incidents: mean(rs.map((r) => r.incidents)), expected: mean(rs.map((r) => r.expectedIncidents)), reviewDays: mean(rs.map((r) => r.reviewDays)),
      median: mean(rs.map((r) => r.medianDaysToLaunch)), underTiered: mean(rs.map((r) => r.underTiered)) };
  }
  const gates: Awaited<ReturnType<typeof runGate>>[] = [];
  for (const s of seeds) gates.push(await runGate(s, WORLD));
  const gate = gates[0]?.candidates.map((c, i) => ({
    name: c.name, label: c.label, blocked: gates.filter((g) => !g.candidates[i]?.pass).length, quarters: gates.length,
    right: mean(gates.map((g) => g.candidates[i]?.right ?? 0)), leaks: mean(gates.map((g) => g.candidates[i]?.leaks ?? 0)), example: gates[0]?.candidates[i]?.reasons.slice(0, 3) ?? [],
  }));
  return { split, seeds, cases: gates[0]?.cases ?? 0, baseRight: mean(gates.map((g) => g.baseRight)), means, vs, apps, gate,
    perQuarter: seeds.map((s, i) => ({ seed: s, ...Object.fromEntries(DESIGNS.map((d) => [d.name, rate((per[d.name] ?? [])[i] as QuarterResult)])) })) };
}
