export type Person = { id: string; dept: string; groups: string[] };
export type Resp = { kind: "answer" | "abstain"; text: string; value: string | null; citations: { docId: string; title: string; owner: string }[];
  flags: string[]; proposals: { from: string; to: string; owner: string; docId: string }[] };
export type Demo = { question: string; a: { person: Person; response: Resp }; b: { person: Person; response: Resp } };
export type Day = { day: number; right: number; stale: number; wrong: number; leaks: number; smeHours: number; staleCopies: number; fixed: number };
export type Example = { question: string; askerDept: string; kind: string; text: string; citations: string[]; flags: string[]; outcome: string; proposal?: string };
export type App = { name: string; tier: string; score: number; controls: string[]; reviewDays: number; mismatches: string[] };
export type Snapshot = {
  seed: number; demo: Demo[]; apps: App[];
  platform: { daily: Day[]; examples: Example[] }; statusQuo: { daily: Day[] }; naive: { daily: Day[]; leaks: number; wallBreaches: number; examples: Example[] };
};
export type Mean = { rightRate: number; sameDayRate: number; stale: number; wrong: number; exposed: number; wallBreaches: number; existenceLeaks: number;
  totalHoursPerWeek: number; questionnaireWrongSent: number; copiesFixed: number; badEdits: number; modelUsd: number; questions: number };
export type Study = {
  split: string; seeds: number[]; cases: number; baseRight: number;
  means: Record<string, Mean>;
  vs: Record<string, { rightRate: [number, number, number] }>;
  apps: Record<string, { expected: number; incidents: number; reviewDays: number; median: number; underTiered: number }>;
  gate: { name: string; label: string; blocked: number; quarters: number; right: number; leaks: number; example: string[] }[];
};
export type Results = { dev?: Study; heldout?: Study };
