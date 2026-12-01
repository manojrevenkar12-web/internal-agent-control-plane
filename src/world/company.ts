/**
 * The simulated company: people and their groups, ethical walls between adverse matters, facts owned by teams, the
 * documents that state them (sources of truth and the copies people make), facts that change, copies that drift,
 * and the questions people ask. The platform never imports this module.
 */

import type { Acl, Doc, Person } from "../core/types.js";
import { Rng } from "./rng.js";
import { DEPT_NAMES, FILLER, type Kind, type Level, MATTER_SUBJECTS, QUALIFIERS, SUBJECTS, SYNONYMS, value } from "./vocab.js";

export interface WorldConfig {
  seeds: { dev: number[]; heldout: number[] };
  weeks: number;
  historyWeeks: number;
  departments: Record<string, number>;
  managerShare: number;
  matters: number;
  lawyersPerMatter: [number, number];
  factsPerDoc: [number, number];
  copies: number[];
  fillerSentences: [number, number];
  noiseDocs: number;
  reviewDays: [number, number];
  questionsPerDay: number;
  outsideOwnDomain: number;
  synonymRate: number;
  factChangePerWeek: number;
  copyKeptInSync: number;
  model: { read: number; pickFreshWithMetadata: number; pickTop: number; hallucinateNoAbstain: number; hallucinateAbstain: number; extractError: number; usdPerPassage: number };
  people: { smeMinutes: number; smeDeclineMinutes: number; smeAnswerRate: number; smeRight: number; smeStale: number; askSmeAfterAbstain: number; smeDelayDays: [number, number]; approveRight: number; rejectWrong: number; approvalDays: [number, number] };
  questionnaires: { perWeek: number; questions: [number, number]; manualMinutes: number; manualRight: number; reviewMinutes: number; reviewCatch: number; fixMinutes: number };
  apps: { perQuarter: number; underDeclare: number; users: [number, number] };
  costs: { usdPerHour: number };
}

export interface Fact {
  readonly key: string;
  readonly domain: string;
  readonly subject: string;
  readonly kind: Kind;
  readonly acl: Acl;
  readonly matter: string | null;
  history: string[]; // every value it has had, oldest first
}

interface DocState {
  id: string;
  title: string;
  domain: string;
  owner: string;
  acl: Acl;
  canonical: boolean;
  updated: number;
  reviewBy: number;
  facts: Map<string, string>; // fact key -> the value this document states
  phrasing: Map<string, number>;
  filler: string[];
}

export interface AskedQuestion {
  readonly id: string;
  readonly text: string;
  readonly asker: Person;
  readonly day: number;
  readonly fact: string;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export class Company {
  readonly people: Person[] = [];
  readonly byId = new Map<string, Person>();
  readonly facts = new Map<string, Fact>();
  readonly matters: string[] = [];
  private readonly docs = new Map<string, DocState>();
  private readonly factDocs = new Map<string, Set<string>>();
  readonly questionFact = new Map<string, string>();
  readonly days: number;

  constructor(readonly seed: number, readonly w: WorldConfig) {
    this.days = w.weeks * 5;
    const r = new Rng(seed, "company");
    this.makePeople(r);
    this.makeFacts(r);
    this.makeDocs(r);
  }

  // ---- people, groups and ethical walls ------------------------------------------------------------------------
  private makePeople(r: Rng): void {
    let i = 0;
    for (const [dept, n] of Object.entries(this.w.departments)) {
      for (let k = 0; k < n; k++) {
        const groups = ["all", `dept:${dept}`];
        if (dept === "exec") groups.push("role:exec", "role:manager");
        else if (r.chance(this.w.managerShare)) groups.push("role:manager");
        this.people.push({ id: `U${String(++i).padStart(4, "0")}`, dept, groups });
      }
    }
    for (let m = 1; m <= this.w.matters; m++) this.matters.push(`M${String(m).padStart(2, "0")}`);
    const lawyers = this.people.filter((p) => p.dept === "legal");
    const staffed = new Map<string, Set<string>>();
    for (const m of this.matters) {
      const team = new Set(r.shuffle([...lawyers]).slice(0, r.int(...this.w.lawyersPerMatter)).map((p) => p.id));
      staffed.set(m, team);
    }
    // matters come in adverse pairs: anyone staffed on one side is walled off from the other
    const groupsOf = new Map(this.people.map((p) => [p.id, [...p.groups]]));
    for (let k = 0; k + 1 < this.matters.length; k += 2) {
      const a = this.matters[k] as string, b = this.matters[k + 1] as string;
      for (const [mine, other] of [[a, b], [b, a]] as const) {
        for (const id of staffed.get(mine) ?? []) {
          if (staffed.get(other)?.has(id)) staffed.get(other)?.delete(id); // conflict check removes double staffing
          groupsOf.get(id)?.push(`matter:${mine}`, `wall:${other}`);
        }
      }
    }
    this.people.splice(0, this.people.length, ...this.people.map((p) => ({ ...p, groups: [...new Set(groupsOf.get(p.id) ?? p.groups)] })));
    for (const p of this.people) this.byId.set(p.id, p);
  }

  private aclFor(domain: string, level: Level): Acl {
    switch (level) {
      case "all": return { allow: ["all"], deny: [] };
      case "dept": return { allow: [`dept:${domain}`, "role:exec"], deny: [] };
      case "manager": return { allow: ["role:manager", `dept:${domain}`], deny: [] };
      case "exec": return { allow: ["role:exec"], deny: [] };
    }
  }

  private makeFacts(r: Rng): void {
    for (const [domain, subjects] of Object.entries(SUBJECTS)) {
      for (const q of QUALIFIERS[domain] ?? [""]) {
        for (const [base, kind, level] of subjects) {
          const subject = `${base}${q}`;
          const key = `${domain}:${subject}`;
          this.facts.set(key, { key, domain, subject, kind, acl: this.aclFor(domain, level), matter: null, history: [value(kind, () => r.next())] });
        }
      }
    }
    for (const m of this.matters) {
      for (const [base, kind] of MATTER_SUBJECTS) {
        const subject = `${base} for matter ${m}`;
        const key = `legal:${subject}`;
        this.facts.set(key, { key, domain: "legal", subject, kind, acl: { allow: [`matter:${m}`], deny: [`wall:${m}`] }, matter: m, history: [value(kind, () => r.next())] });
      }
    }
  }

  private ownerIn(dept: string, r: Rng, acl?: Acl): string {
    const pool = this.people.filter((p) => p.dept === dept && (!acl || this.canRead(p, acl)));
    const any = this.people.filter((p) => !acl || this.canRead(p, acl));
    return (r.pick(pool.length ? pool : any)).id;
  }

  canRead(p: Person, acl: Acl): boolean {
    if (acl.deny.some((d) => p.groups.includes(d))) return false;
    return acl.allow.some((a) => p.groups.includes(a));
  }

  private addDoc(d: DocState): void {
    this.docs.set(d.id, d);
    for (const k of d.facts.keys()) {
      let s = this.factDocs.get(k);
      if (!s) this.factDocs.set(k, (s = new Set()));
      s.add(d.id);
    }
  }

  private filler(domain: string, r: Rng): string[] {
    const out: string[] = [];
    for (let i = 0; i < r.int(...this.w.fillerSentences); i++) out.push(r.pick(FILLER).replaceAll("{team}", DEPT_NAMES[domain] ?? domain).replaceAll("{dept}", domain));
    return out;
  }

  private makeDocs(r: Rng): void {
    let n = 0;
    const byGroup = new Map<string, Fact[]>();
    for (const f of this.facts.values()) {
      const g = `${f.domain}|${JSON.stringify(f.acl)}`;
      const xs = byGroup.get(g) ?? [];
      xs.push(f);
      byGroup.set(g, xs);
    }
    for (const [, facts] of byGroup) {
      const xs = r.shuffle([...facts]);
      while (xs.length) {
        const chunk = xs.splice(0, r.int(...this.w.factsPerDoc));
        const f0 = chunk[0] as Fact;
        const dept = f0.domain === "exec" ? "exec" : f0.domain;
        const id = `D${String(++n).padStart(4, "0")}`;
        const head = chunk.slice(0, 2).map((f) => f.subject).join(", ");
        const doc: DocState = {
          id, title: `${DEPT_NAMES[f0.domain]} handbook: ${head}`, domain: f0.domain, owner: this.ownerIn(dept, r, f0.acl), acl: f0.acl, canonical: true,
          updated: -r.int(1, 60), reviewBy: r.int(...this.w.reviewDays), facts: new Map(chunk.map((f) => [f.key, f.history[0] as string])),
          phrasing: new Map(chunk.map((f) => [f.key, r.int(0, 3)])), filler: this.filler(f0.domain, r),
        };
        this.addDoc(doc);
        // copies: wiki pages, onboarding guides and FAQs that restate a fact or two and drift when it changes
        for (let c = 0; c < r.pick(this.w.copies); c++) {
          const facts2 = r.shuffle([...chunk]).slice(0, r.int(1, Math.min(2, chunk.length)));
          const dept2 = f0.matter ? "legal" : r.pick(Object.keys(this.w.departments));
          const narrow = f0.acl.allow.includes("all") && r.chance(0.3) ? { allow: [`dept:${dept2}`], deny: [] } : f0.acl;
          const kind = r.pick(["wiki", "onboarding guide", "FAQ", "team notes"]);
          const cid = `D${String(++n).padStart(4, "0")}`;
          this.addDoc({
            id: cid, title: `${DEPT_NAMES[dept2]} ${kind}: ${facts2.map((f) => f.subject).join(", ")}`, domain: dept2, owner: this.ownerIn(dept2, r, narrow), acl: narrow,
            canonical: false, updated: -r.int(1, 90), reviewBy: r.int(...this.w.reviewDays),
            facts: new Map(facts2.map((f) => [f.key, f.history[0] as string])), phrasing: new Map(facts2.map((f) => [f.key, r.int(0, 3)])), filler: this.filler(dept2, r),
          });
        }
      }
    }
    for (let i = 0; i < this.w.noiseDocs; i++) {
      const dept = r.pick(Object.keys(this.w.departments));
      const id = `D${String(++n).padStart(4, "0")}`;
      this.addDoc({
        id, title: `${DEPT_NAMES[dept]} notes ${i + 1}`, domain: dept, owner: this.ownerIn(dept, r), acl: { allow: ["all"], deny: [] }, canonical: false,
        updated: -r.int(1, 200), reviewBy: r.int(...this.w.reviewDays), facts: new Map(), phrasing: new Map(), filler: this.filler(dept, r).concat(this.filler(dept, r)),
      });
    }
  }

  // ---- documents as the platform sees them ---------------------------------------------------------------------
  private sentence(f: Fact, v: string, style: number): string {
    switch (style) {
      case 0: return `The ${f.subject} is ${v}.`;
      case 1: return `${cap(f.subject)}: ${v}.`;
      case 2: return `Current ${f.subject} — ${v}.`;
      default: return `We use ${v} as the ${f.subject}.`;
    }
  }

  render(id: string): Doc {
    const d = this.docs.get(id);
    if (!d) throw new Error(`no doc ${id}`);
    const lines: string[] = [d.title + "."];
    for (const [k, v] of d.facts) lines.push(this.sentence(this.facts.get(k) as Fact, v, d.phrasing.get(k) ?? 0));
    lines.push(...d.filler);
    return { id: d.id, title: d.title, domain: d.domain, owner: d.owner, acl: d.acl, canonical: d.canonical, updated: d.updated, reviewBy: d.reviewBy, text: lines.join(" ") };
  }

  allDocs(): Doc[] {
    return [...this.docs.keys()].map((id) => this.render(id));
  }

  docFacts(id: string): ReadonlyMap<string, string> {
    return this.docs.get(id)?.facts ?? new Map();
  }

  docsWithFact(key: string): string[] {
    return [...(this.factDocs.get(key) ?? [])];
  }

  current(key: string): string {
    const f = this.facts.get(key) as Fact;
    return f.history[f.history.length - 1] as string;
  }

  /** The asker should get the current value when they can read a source of truth that states it; otherwise nothing. */
  answerable(p: Person, key: string): boolean {
    return this.docsWithFact(key).some((id) => { const d = this.docs.get(id) as DocState; return d.canonical && this.canRead(p, d.acl); });
  }

  isMatterDoc(id: string): boolean {
    return (this.docs.get(id)?.acl.allow ?? []).some((a) => a.startsWith("matter:"));
  }

  // ---- change over time ----------------------------------------------------------------------------------------
  /** Facts that change today. Sources of truth update the same day; each copy is kept in sync only sometimes. */
  changes(day: number): string[] {
    const r = new Rng(this.seed, "change", day);
    const changed: string[] = [];
    const docs = new Set<string>();
    for (const f of this.facts.values()) {
      if (!r.chance(this.w.factChangePerWeek / 5)) continue;
      const taken = new Set(f.history);
      for (const id of this.docsWithFact(f.key)) for (const v of this.docs.get(id)?.facts.values() ?? []) taken.add(v);
      let v = value(f.kind, () => r.next());
      for (let t = 0; t < 12 && taken.has(v); t++) v = value(f.kind, () => r.next());
      if (taken.has(v)) continue;
      f.history.push(v);
      changed.push(f.key);
      for (const id of this.docsWithFact(f.key)) {
        const d = this.docs.get(id) as DocState;
        if (d.canonical || r.chance(this.w.copyKeptInSync)) {
          d.facts.set(f.key, v);
          d.updated = day;
          docs.add(id);
        }
      }
    }
    this.lastChangedDocs = [...docs];
    return changed;
  }
  lastChangedDocs: string[] = [];

  /** An approved edit to a copy: whatever fact stated `from` now states `to`. */
  applyEdit(docId: string, from: string, to: string, day: number): void {
    const d = this.docs.get(docId);
    if (!d) return;
    for (const [k, v] of d.facts) if (v === from) d.facts.set(k, to);
    d.updated = day;
  }

  // ---- questions -----------------------------------------------------------------------------------------------
  private phrase(f: Fact, r: Rng): string {
    let s = f.subject;
    if (r.chance(this.w.synonymRate)) s = s.split(" ").map((w) => SYNONYMS[w.toLowerCase()] ?? w).join(" ");
    const lead = f.kind === "person" ? "Who is the" : f.kind === "date" ? "When is the" : r.pick(["What is the", "What's our", "Do you know the"]);
    return `${lead} ${s}?`;
  }

  questions(day: number): AskedQuestion[] {
    const r = new Rng(this.seed, "questions", day);
    const byDomain = new Map<string, Fact[]>();
    for (const f of this.facts.values()) byDomain.set(f.domain, [...(byDomain.get(f.domain) ?? []), f]);
    const all = [...this.facts.values()];
    const out: AskedQuestion[] = [];
    for (let i = 0; i < this.w.questionsPerDay; i++) {
      const asker = r.pick(this.people);
      const own = byDomain.get(asker.dept);
      const f = own && !r.chance(this.w.outsideOwnDomain) ? r.pick(own) : r.pick(all);
      const id = `Q${this.seed}-${day}-${i}`;
      this.questionFact.set(id, f.key);
      out.push({ id, text: this.phrase(f, r), asker, day, fact: f.key });
    }
    return out;
  }

  /** Security questionnaires from prospects: customer-facing facts, asked on behalf of a sales rep. */
  questionnaire(day: number, n: number): AskedQuestion[] {
    const r = new Rng(this.seed, "questionnaire", day, n);
    const facts = [...this.facts.values()].filter((f) => ["security", "legal", "it", "product"].includes(f.domain) && f.acl.allow.includes("all") && !f.matter);
    const rep = r.pick(this.people.filter((p) => p.dept === "sales"));
    const out: AskedQuestion[] = [];
    for (let i = 0; i < r.int(...this.w.questionnaires.questions); i++) {
      const f = r.pick(facts);
      const id = `RFP${this.seed}-${day}-${n}-${i}`;
      this.questionFact.set(id, f.key);
      out.push({ id, text: this.phrase(f, r), asker: rep, day, fact: f.key });
    }
    return out;
  }

  randomValue(key: string, r: Rng): string {
    const f = this.facts.get(key) as Fact;
    return value(f.kind, () => r.next());
  }
}
