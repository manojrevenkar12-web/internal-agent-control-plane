import { createHash } from "node:crypto";
import type { Acl, Doc, Person } from "./types.js";

export function canRead(p: Person, acl: Acl): boolean {
  const g = new Set(p.groups);
  if (acl.deny.some((d) => g.has(d))) return false;
  return acl.allow.some((a) => g.has(a));
}

export const readable = (p: Person, d: Doc): boolean => canRead(p, d.acl);

/** Two people with the same fingerprint can read exactly the same documents, so they may share cached answers. */
export function permissionFingerprint(p: Person): string {
  return createHash("sha256").update([...p.groups].sort().join("|")).digest("hex").slice(0, 16);
}
