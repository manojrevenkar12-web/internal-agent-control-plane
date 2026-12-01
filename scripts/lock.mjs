// Held-out lock: the held-out report and the code and settings that produced it, by sha256. Node standard library
// only, so CI can verify it before installing anything. `node scripts/lock.mjs write` creates it once.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const ROOT = new URL("../", import.meta.url);
const LOCK = new URL("reports/heldout.lock", ROOT);
export const COVERED = [
  "reports/heldout.json", "config/world.json", "config/guardrails.json",
  "src/core/agent.ts", "src/core/acl.ts", "src/core/retrieval.ts", "src/core/text.ts", "src/core/knowledge.ts", "src/core/guardrails.ts", "src/core/evals.ts", "src/core/types.ts",
  "src/world/company.ts", "src/world/vocab.ts", "src/world/model.ts", "src/world/apps.ts", "src/world/rng.ts",
  "src/lab/run.ts", "src/lab/designs.ts", "src/lab/apps.ts", "src/lab/gate.ts", "src/lab/experiments.ts",
];
const sha = (f) => createHash("sha256").update(readFileSync(new URL(f, ROOT))).digest("hex");

if (process.argv[2] === "write") {
  writeFileSync(LOCK, JSON.stringify(Object.fromEntries(COVERED.map((f) => [f, sha(f)])), null, 1) + "\n");
  console.log("held-out lock written");
} else {
  if (!existsSync(LOCK)) { console.log("no held-out lock"); process.exit(1); }
  const want = JSON.parse(readFileSync(LOCK, "utf8"));
  const bad = Object.entries(want).filter(([f, h]) => !existsSync(new URL(f, ROOT)) || sha(f) !== h).map(([f]) => f);
  console.log(bad.length ? `held-out lock MISMATCH: ${bad.join(", ")}` : "held-out lock verified");
  process.exit(bad.length ? 1 : 0);
}
