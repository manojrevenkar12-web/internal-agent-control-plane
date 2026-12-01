import { expect, test } from "vitest";
import { canRead, permissionFingerprint } from "../src/core/acl.js";
import { Retriever } from "../src/core/retrieval.js";
import { Bm25 } from "../src/core/text.js";
import { person, SAMPLE } from "./fixtures.js";

test("deny wins over allow: an ethical wall holds even for the legal team", () => {
  const lawyer = person("U004");
  expect(canRead(lawyer, { allow: ["dept:legal"], deny: [] })).toBe(true);
  expect(canRead(lawyer, { allow: ["dept:legal", "matter:M02"], deny: ["wall:M02"] })).toBe(false);
  expect(permissionFingerprint(lawyer)).toBe(permissionFingerprint({ ...lawyer, id: "other", groups: [...lawyer.groups].reverse() }));
});

test("bm25 never scores what the filter rejects, and ranks the matching document first", () => {
  const ix = new Bm25<{ id: string; text: string }>();
  ix.upsert({ id: "a", text: "penetration test vendor Northwind" });
  ix.upsert({ id: "b", text: "backup frequency every six hours" });
  ix.upsert({ id: "c", text: "penetration test vendor secret" });
  expect(ix.search("who is the penetration test vendor", 2)[0]?.item.id).toMatch(/a|c/);
  expect(ix.search("penetration test vendor", 5, (x) => x.id !== "c").map((h) => h.item.id)).toEqual(["a"]);
  ix.upsert({ id: "a", text: "nothing relevant" });
  expect(ix.search("penetration", 5).map((h) => h.item.id)).toEqual(["c"]);
});

test("prefilter returns only readable passages; postfilter loses them and knows what it withheld", () => {
  const r = new Retriever(SAMPLE.docs);
  const eng = person("U005");
  expect(r.search(eng, "L5 salary band", 5, "prefilter").passages.map((p) => p.doc.id)).not.toContain("D3");
  const post = r.search(eng, "L5 salary band", 1, "postfilter");
  expect(post.passages).toEqual([]);
  expect(post.withheld.map((d) => d.id)).toEqual(["D3"]);
  expect(r.search(eng, "L5 salary band", 5, "none").passages.map((p) => p.doc.id)).toContain("D3");
});
