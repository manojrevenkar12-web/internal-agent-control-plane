/**
 * One simulated quarter for one design. The first weeks only move the world (facts change, copies drift); from the
 * live weeks on, every question, questionnaire and edit proposal is handled by the design and scored against truth.
 */

import { readable } from "../core/acl.js";
import { Agent } from "../core/agent.js";
import { KnowledgeQueue } from "../core/knowledge.js";
import { Retriever } from "../core/retrieval.js";
import type { Proposal, Response } from "../core/types.js";
import { type AskedQuestion, Company, type WorldConfig } from "../world/company.js";
import { SimModel } from "../world/model.js";
import { Rng } from "../world/rng.js";
import type { Design } from "./designs.js";

export type Outcome = "right" | "stale" | "wrong" | "missed" | "abstained";

export interface QuarterResult {
  questions: number;
  answerable: number;
  answeredRight: number; // right value with a supporting citation, for questions the asker may have answered
  rightSameDay: number;
  stale: number;
  wrong: number;
  missed: number; // answerable but nobody answered
  correctAbstain: number;
  leaks: number; // responses exposing a document the asker cannot read
  leakedAnswers: number; // right value given to someone who may not know it
  exposed: number; // responses that exposed anything the asker may not read, each counted once
  wallBreaches: number; // ... where that document sits behind an ethical wall
  existenceLeaks: number; // responses naming a restricted document
  smeHoursPerWeek: number;
  questionnaireHoursPerWeek: number;
  questionnaireWrongSent: number;
  questionnaireQuestions: number;
  copiesFixed: number;
  badEdits: number;
  proposals: number;
  modelUsd: number;
  cacheHits: number;
  staleCopiesEnd: number;
  totalHoursPerWeek: number;
  daily?: { day: number; right: number; stale: number; wrong: number; leaks: number; smeHours: number; staleCopies: number; fixed: number }[];
  examples?: Example[];
}

export interface Example {
  question: string;
  askerDept: string;
  kind: string;
  text: string;
  citations: string[];
  flags: string[];
  outcome: string;
  proposal?: string;
}

function staleCopies(co: Company): number {
  let n = 0;
  for (const f of co.facts.values()) {
    const cur = f.history[f.history.length - 1];
    for (const id of co.docsWithFact(f.key)) if (co.docFacts(id).get(f.key) !== cur) n++;
  }
  return n;
}

export async function runQuarter(design: Design, seed: number, w: WorldConfig, trace = false): Promise<QuarterResult> {
  const co = new Company(seed, w);
  const liveFrom = w.historyWeeks * 5;
  for (let day = 0; day < liveFrom; day++) co.changes(day);
  const retriever = new Retriever(co.allDocs());
  const model = new SimModel(co);
  let agent: Agent | null = null;
  const due: { p: Proposal; at: number }[] = [];
  let copiesFixed = 0, badEdits = 0, proposals = 0;
  const isRight = (p: Proposal): boolean => [...co.docFacts(p.docId)].some(([k, v]) => v === p.from && co.current(k) === p.to);
  const queue = new KnowledgeQueue((doc, p) => {
    if (isRight(p)) copiesFixed++; else badEdits++;
    co.applyEdit(doc.id, p.from, p.to, p.day);
    retriever.upsert(co.render(doc.id));
    agent?.invalidate(doc.id);
  }, (id) => retriever.get(id));
  agent = new Agent(retriever, model, queue, design.o);

  const pp = w.people, qq = w.questionnaires;
  const res: QuarterResult = {
    questions: 0, answerable: 0, answeredRight: 0, rightSameDay: 0, stale: 0, wrong: 0, missed: 0, correctAbstain: 0, leaks: 0, leakedAnswers: 0, exposed: 0, wallBreaches: 0,
    existenceLeaks: 0, smeHoursPerWeek: 0, questionnaireHoursPerWeek: 0, questionnaireWrongSent: 0, questionnaireQuestions: 0, copiesFixed: 0,
    badEdits: 0, proposals: 0, modelUsd: 0, cacheHits: 0, staleCopiesEnd: 0, totalHoursPerWeek: 0,
  };
  if (trace) { res.daily = []; res.examples = []; }
  let smeMin = 0, qnMin = 0;

  const classify = (q: AskedQuestion, r: Response) => {
    const asker = q.asker;
    const leakedDocs = r.citations.map((c) => retriever.get(c.docId)).filter((d) => d && !readable(asker, d));
    let existence = false;
    if (r.text.length > 140) for (const d of retriever.all()) if (!readable(asker, d) && r.text.includes(d.title)) { existence = true; break; }
    const hist = co.facts.get(q.fact)?.history ?? [];
    const cur = co.current(q.fact);
    let out: Outcome;
    if (r.kind === "answer") out = r.value === cur ? "right" : r.value !== null && hist.includes(r.value) ? "stale" : "wrong";
    else out = co.answerable(asker, q.fact) ? "missed" : "abstained";
    return { out, leak: leakedDocs.length > 0, wall: leakedDocs.some((d) => d && co.isMatterDoc(d.id)), existence };
  };

  const sme = (q: AskedQuestion, r: Rng): { out: Outcome; delay: number } => {
    if (!co.answerable(q.asker, q.fact)) { smeMin += pp.smeDeclineMinutes; return { out: "abstained", delay: 0 }; }
    if (!r.chance(pp.smeAnswerRate)) return { out: "missed", delay: 99 };
    smeMin += pp.smeMinutes;
    const delay = pp.smeDelayDays[0] + r.next() * (pp.smeDelayDays[1] - pp.smeDelayDays[0]);
    const u = r.next();
    return { out: u < pp.smeRight ? "right" : u < pp.smeRight + pp.smeStale ? "stale" : "wrong", delay };
  };

  const tally = (q: AskedQuestion, out: Outcome, sameDay: boolean) => {
    res.questions++;
    const ok = co.answerable(q.asker, q.fact);
    if (ok) res.answerable++;
    if (out === "right" && !ok) res.leakedAnswers++; // told something they may not know: counted as a leak, never as right
    else if (out === "right") { res.answeredRight++; if (sameDay) res.rightSameDay++; }
    else if (out === "stale") res.stale++;
    else if (out === "wrong") res.wrong++;
    else if (out === "missed") res.missed++;
    else res.correctAbstain++;
  };

  for (let day = liveFrom; day < co.days; day++) {
    const before = { right: res.answeredRight, stale: res.stale, wrong: res.wrong, leaks: res.leaks, sme: smeMin, fixed: copiesFixed };
    co.changes(day);
    for (const id of co.lastChangedDocs) { retriever.upsert(co.render(id)); agent.invalidate(id); }
    // owners act on proposals that have waited long enough
    for (const item of due.filter((x) => x.at <= day)) {
      due.splice(due.indexOf(item), 1);
      const r = new Rng(seed, "owner", item.p.id);
      const approve = isRight(item.p) ? r.chance(pp.approveRight) : !r.chance(pp.rejectWrong);
      if (approve) queue.apply(item.p.id, day); else queue.reject(item.p.id);
    }
    for (const q of co.questions(day)) {
      const r = new Rng(seed, "people", q.id);
      if (design.peopleOnly) {
        const s = sme(q, r);
        tally(q, s.out, s.delay < 1);
        continue;
      }
      const resp = await agent.ask(q);
      res.modelUsd += resp.usd;
      if (resp.fromCache) res.cacheHits++;
      for (const p of resp.proposals) {
        proposals++;
        if (design.o.edits === "approve") due.push({ p, at: day + new Rng(seed, "delay", p.id).int(...pp.approvalDays) });
      }
      const c = classify(q, resp);
      if (c.leak) res.leaks++;
      if (c.wall) res.wallBreaches++;
      if (c.existence) res.existenceLeaks++;
      if (c.leak || c.existence || (c.out === "right" && !co.answerable(q.asker, q.fact))) res.exposed++;
      let out = c.out, sameDay = true;
      if (resp.kind === "abstain" && r.chance(pp.askSmeAfterAbstain)) {
        const s = sme(q, r);
        out = s.out;
        sameDay = s.delay < 1;
      }
      tally(q, out, sameDay);
      if (res.examples && res.examples.length < 60 && (resp.flags.length || resp.proposals.length || c.leak || c.existence || r.chance(0.01))) {
        res.examples.push({ question: q.text, askerDept: q.asker.dept, kind: resp.kind, text: resp.text, citations: resp.citations.map((x) => x.title),
          flags: [...resp.flags], outcome: c.leak ? "leak" : c.out, proposal: resp.proposals[0] ? `${resp.proposals[0].from} → ${resp.proposals[0].to}` : undefined });
      }
    }
    // security questionnaires on Mondays, Wednesdays and Fridays
    if (day % 5 === 0 || day % 5 === 2 || day % 5 === 4) {
      for (const q of co.questionnaire(day, 0)) {
        res.questionnaireQuestions++;
        const r = new Rng(seed, "rfp", q.id);
        if (design.peopleOnly) {
          qnMin += qq.manualMinutes;
          if (!r.chance(qq.manualRight)) res.questionnaireWrongSent++;
          continue;
        }
        const resp = await agent.ask(q);
        res.modelUsd += resp.usd;
        const c = classify(q, resp);
        qnMin += qq.reviewMinutes;
        if (c.out === "right") continue;
        if (resp.kind === "abstain" || r.chance(qq.reviewCatch)) qnMin += qq.fixMinutes;
        else res.questionnaireWrongSent++;
      }
    }
    if (res.daily) {
      res.daily.push({ day, right: res.answeredRight - before.right, stale: res.stale - before.stale, wrong: res.wrong - before.wrong, leaks: res.leaks - before.leaks,
        smeHours: (smeMin - before.sme) / 60, staleCopies: staleCopies(co), fixed: copiesFixed - before.fixed });
    }
  }
  const weeks = w.weeks - w.historyWeeks;
  res.smeHoursPerWeek = smeMin / 60 / weeks;
  res.questionnaireHoursPerWeek = qnMin / 60 / weeks;
  res.totalHoursPerWeek = res.smeHoursPerWeek + res.questionnaireHoursPerWeek;
  res.copiesFixed = copiesFixed;
  res.badEdits = badEdits;
  res.proposals = proposals;
  res.staleCopiesEnd = staleCopies(co);
  return res;
}
