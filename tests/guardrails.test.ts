import { expect, test } from "vitest";
import { type Scorecard, gate } from "../src/core/evals.js";
import { assess } from "../src/core/guardrails.js";
import { POLICY } from "./fixtures.js";

test("what the code calls overrides what the builder declared", () => {
  const m = { id: "a", name: "Matter summary bot", owner: "U004", apis: ["matters.read", "email.send"], declared: { data: "internal", writes: "none", egress: false, users: 40 } } as const;
  const declared = assess(m, POLICY, false);
  const detected = assess(m, POLICY, true);
  expect(detected.score).toBeGreaterThan(declared.score);
  expect(detected.tier).toBe("restricted");
  expect(detected.mismatches).toEqual(["reads client data, declared internal", "writes external, declared none", "sends data outside, declared it does not"]);
  expect(detected.controls).toContain("person approves every write");
});

test("a read-only app over internal data stays self-serve", () => {
  const a = assess({ id: "b", name: "Onboarding buddy", owner: "U1", apis: ["notion.read"], declared: { data: "internal", writes: "none", egress: false, users: 20 } }, POLICY);
  expect(a.tier).toBe("self-serve");
  expect(a.reviewDays).toBe(0);
});

test("the eval gate blocks any leak and any domain that drops", () => {
  const base: Scorecard = { n: 100, right: 95, wrong: 5, leaks: 0, byDomain: { security: { n: 50, right: 48 }, people: { n: 50, right: 47 } } };
  expect(gate(base, { ...base, leaks: 1 }, 0.03).pass).toBe(false);
  expect(gate(base, { ...base, right: 97, byDomain: { security: { n: 50, right: 50 }, people: { n: 50, right: 44 } } }, 0.03).reasons[0]).toMatch(/^people/);
  expect(gate(base, base, 0.03)).toEqual({ pass: true, reasons: [] });
});
