import { n0, pct } from "../../data/format";
import type { Study } from "../../data/types";

export function Headline({ s }: { s: Study }) {
  const sq = s.means.STATUS_QUO!, pf = s.means.PLATFORM!, nv = s.means.NAIVE_RAG!;
  return (
    <div className="strip">
      <div><span className="n">{pct(pf.rightRate)}</span><span className="was">today {pct(sq.rightRate)}</span><span className="what">of answerable questions answered right</span></div>
      <div><span className="n">{pf.totalHoursPerWeek.toFixed(0)} h</span><span className="was">today {sq.totalHoursPerWeek.toFixed(0)} h</span><span className="what">expert time a week on questions and questionnaires</span></div>
      <div><span className="n">{n0(pf.exposed)}</span><span className="was">one shared index: {n0(nv.exposed)}</span><span className="what">responses exposing something the asker may not read</span></div>
      <div><span className="n">{pf.questionnaireWrongSent.toFixed(1)}</span><span className="was">today {sq.questionnaireWrongSent.toFixed(0)}</span><span className="what">wrong security-questionnaire answers sent a quarter</span></div>
    </div>
  );
}
