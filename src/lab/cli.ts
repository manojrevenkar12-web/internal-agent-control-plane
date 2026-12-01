import { existsSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { runSplit } from "./experiments.js";
import { writeReadme } from "./report.js";
import { writeSnapshot } from "./snapshot.js";

const cmd = process.argv[2];
const reports = new URL("../../reports/", import.meta.url);
if (cmd === "dev" || cmd === "heldout") {
  if (cmd === "heldout" && existsSync(new URL("heldout.json", reports))) {
    console.error("held-out already ran; reports/heldout.json is locked.");
    process.exit(1);
  }
  const r = await runSplit(cmd);
  writeFileSync(new URL(`${cmd}.json`, reports), JSON.stringify(r, null, 1) + "\n");
  if (cmd === "heldout") execFileSync("node", [new URL("../../scripts/lock.mjs", import.meta.url).pathname, "write"], { stdio: "inherit" });
  writeReadme();
} else if (cmd === "report") writeReadme();
else if (cmd === "snapshot") await writeSnapshot();
else {
  console.error("usage: cli.ts dev | heldout | report | snapshot");
  process.exit(2);
}
