import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("the shipped core never imports the simulator or the lab", () => {
  const dir = new URL("../src/core/", import.meta.url);
  const bad = readdirSync(dir).filter((f) => /from "\.\.\/(world|lab)\//.test(readFileSync(new URL(f, dir), "utf8")));
  expect(bad).toEqual([]);
});
