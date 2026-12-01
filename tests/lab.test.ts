import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { CONTROL_PLANE, NAIVE_RAG, STATUS_QUO } from "../src/lab/designs.js";
import { WORLD } from "../src/lab/experiments.js";
import { runQuarter } from "../src/lab/run.js";
import { Company } from "../src/world/company.js";

test("the simulated company is deterministic and walls lawyers off adverse matters", () => {
  const a = new Company(1, WORLD), b = new Company(1, WORLD);
  expect(a.allDocs().map((d) => d.text)).toEqual(b.allDocs().map((d) => d.text));
  const walled = a.people.filter((p) => p.groups.some((g) => g.startsWith("wall:")));
  expect(walled.length).toBeGreaterThan(0);
  for (const p of walled) for (const g of p.groups.filter((x) => x.startsWith("wall:"))) expect(p.groups).not.toContain(`matter:${g.slice(5)}`);
});

test("on a dev quarter the control plane leaks nothing and beats today and a shared index", async () => {
  const [pf, sq, nv] = await Promise.all([runQuarter(CONTROL_PLANE, 1, WORLD), runQuarter(STATUS_QUO, 1, WORLD), runQuarter(NAIVE_RAG, 1, WORLD)]);
  expect(pf.leaks + pf.leakedAnswers + pf.existenceLeaks).toBe(0);
  expect(nv.leaks).toBeGreaterThan(100);
  expect(pf.answeredRight / pf.answerable).toBeGreaterThan(sq.answeredRight / sq.answerable);
  expect(pf.totalHoursPerWeek).toBeLessThan(sq.totalHoursPerWeek / 5);
});

test("the held-out lock matches its files when it exists", () => {
  const lock = new URL("../reports/heldout.lock", import.meta.url);
  if (!existsSync(lock)) return;
  const want = JSON.parse(readFileSync(lock, "utf8")) as Record<string, string>;
  for (const [f, h] of Object.entries(want)) expect(createHash("sha256").update(readFileSync(new URL(`../${f}`, import.meta.url))).digest("hex"), f).toBe(h);
});
