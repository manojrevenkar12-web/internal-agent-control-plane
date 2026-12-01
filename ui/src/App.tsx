import { Failed, Loading } from "./components/State";
import type { Results, Snapshot } from "./data/types";
import { useJson } from "./data/useJson";
import { Apps } from "./features/apps/Apps";
import { Designs } from "./features/designs/Designs";
import { Drift } from "./features/drift/Drift";
import { Feed } from "./features/feed/Feed";
import { Gate } from "./features/gate/Gate";
import { Headline } from "./features/headline/Headline";
import { SameQuestion } from "./features/samequestion/SameQuestion";

export function App() {
  const snap = useJson<Snapshot>("data/snapshot.json");
  const res = useJson<Results>("data/results.json");
  if (snap.state === "loading" || res.state === "loading") return <main className="wrap"><Loading what="the control plane" /></main>;
  if (snap.state === "error") return <main className="wrap"><Failed message={snap.message} hint="Run `npm run snapshot`, then `npm run data` in ui/." /></main>;
  if (res.state === "error") return <main className="wrap"><Failed message={res.message} hint="Run `npm run dev`, then `npm run data` in ui/." /></main>;
  const s = snap.data;
  const study = res.data.heldout ?? res.data.dev;
  if (!study) return <main className="wrap"><Failed message="No results yet." hint="Run `npm run dev`, then `npm run data` in ui/." /></main>;
  return (
    <main className="wrap">
      <header className="top">
        <div>
          <h1>One knowledge agent. Every answer scoped to who is asking.</h1>
          <p>Internal AI for a 1,000-person company: answers with sources, knowledge that stays owned by the team that wrote it, and guardrails sized to what an app could break.</p>
        </div>
        <div className="meta"><strong>{study.seeds.length} {study.split === "heldout" ? "held-out" : "dev"} quarters</strong>simulated company, locked results</div>
      </header>

      <SameQuestion demo={s.demo} />
      <p className="soft small" style={{ marginTop: 10 }}>Live output of the shipped agent on the sample knowledge base, with the offline reader in place of Claude.</p>

      <Headline s={study} />

      <section aria-labelledby="h-designs">
        <h2 id="h-designs">The shortcuts teams take, measured on the same quarters</h2>
        <p className="lede">Same people, same questions, same model draws. A shared index answers more than people do and leaks in a third of its responses; a cache shared across permissions looks best of all until you count what it exposed.</p>
        <Designs s={study} />
      </section>

      <section aria-labelledby="h-drift">
        <h2 id="h-drift">Copies that drift, and the agent that notices</h2>
        <p className="lede">Facts change; the wiki pages, guides and FAQs that restate them often do not. When the agent reads a copy that disagrees with its source of truth, the copy's owner gets a proposed fix.</p>
        <Drift cp={s.platform.daily} today={s.statusQuo.daily} />
      </section>

      <section aria-labelledby="h-gate">
        <h2 id="h-gate">The eval gate, with permission probes</h2>
        <p className="lede">{study.cases} labelled cases a quarter, including the same question from someone who may read the answer and someone who may not. A change ships with zero leaks and no team worse off.</p>
        <Gate s={study} />
      </section>

      <section aria-labelledby="h-apps">
        <h2 id="h-apps">Guardrails sized to the blast radius</h2>
        <p className="lede">Each internal app is tiered from the riskier of what its builder declared and what its code calls. A quarter of builders understate it.</p>
        <Apps s={study} apps={s.apps} />
      </section>

      <section aria-labelledby="h-feed">
        <h2 id="h-feed">Answers that came with a warning</h2>
        <Feed items={s.platform.examples} />
      </section>
    </main>
  );
}
