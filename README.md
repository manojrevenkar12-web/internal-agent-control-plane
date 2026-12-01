# internal-agent-control-plane

The layer under a company's internal AI: a Slack knowledge agent that only cites what the asker may read, knowledge
that stays owned by the team that wrote it (the agent proposes edits, owners approve them), guardrails for internal
apps that scale with how much damage an app could do, and an eval gate with permission probes that blocks a change
before it leaks. TypeScript on Node, Claude through the Messages API and MCP, Terraform on AWS.

At a company where everyone already uses AI, an internal agent is not judged on adoption. It is judged on whether it
is right, whether it is current, and whether it ever shows someone a salary band, a board date or a document from the
other side of an ethical wall. This project measures all three, on the same simulated company, against the shortcuts
teams usually take.

<!-- headline:start -->
Measured on 6 held-out quarters (seeds 51, 52, 53, 54, 55, 56) of a simulated 1,000-person company: 11 teams, 12 legal matters behind ethical walls, facts that change and copies that drift.

| | People answer in Slack (today) | Control plane | |
|---|---:|---:|---|
| Answerable questions answered right | 80.1% | **98.3%** | +18.2 points |
| ... answered right the same day | 25.4% | **97.6%** |  |
| Stale or wrong answers a quarter | 233 | **19** |  |
| Expert hours a week (Slack questions + security questionnaires) | 110 | **9.6** | 101 hours back |
| Wrong questionnaire answers sent to prospects a quarter | 63 | **1.3** |  |
| Responses exposing something the asker may not read | 0 | **0** |  |
| Model spend a quarter | $0 | **$27** | 700 questions a week |

- **The leak is in the shortcut, not the model.** One shared index answers 86.8% right but exposes something the asker may not read in 2,056 responses a quarter, 897 of them across an ethical wall. Filtering after ranking stops the content leaks but names withheld documents 1,721 times.
- **The eval gate catches what an average hides.** A shared answer cache scores 98.8% right in production terms and exposes restricted answers in 401 responses a quarter; on the golden set with permission probes it exposed restricted documents 125 times and was blocked in 6 of 6 quarters.
- **Copies stop drifting.** The agent proposes 99 fixes to stale copies a quarter and owners approve them: 41 copies fixed, 3 bad edits. Letting the agent edit on its own fixes more and breaks 77.
- **Guardrails that scale with blast radius.** Tiering internal apps from what their code calls cuts expected incidents from 4.4 to 1.5 a quarter against light controls for all, with 178 review days instead of 480 for reviewing everything (which gets 0.7).
<!-- headline:end -->

![Dashboard](docs/dashboard.png)

## How it works

```
question ─► identity ─► permission-scoped retrieval ─► Claude reads ─► citation check ─► egress check ─► answer
 (Slack,     (signed      only documents the asker      with owner,     every cited doc     nothing the asker   with sources
  MCP,        Slack id,   may read are ever scored      canonical flag  must contain the    may not read leaves  and owners
  HTTP)       SSO proxy)  (BM25, deny-wins ACLs)        and edit date   answer, else no     the service, cache
                                                                         answer              or not
                                       └─► copy disagrees with the source of truth ─► proposal ─► owner approves ─► edit
```

- **Access is decided before ranking.** Retrieval scores only documents the asker can read; deny groups win, which is
  how ethical walls between adverse matters work. Answers are cached per permission fingerprint, and an egress check
  re-verifies every citation against the asker's access on the way out.
- **The model reads, code decides.** Claude returns JSON (answer, citations, what each passage said). The service
  drops answers no cited passage supports, flags sources past their review date, and turns disagreements between a
  copy and the source of truth into proposals for the copy's owner.
- **Guardrails scale with blast radius.** An internal app's tier comes from what it touches (data class, writes,
  egress, users), taking the riskier of what its builder declared and what its code calls. Tiers set the controls:
  SSO and audit for everything; vault secrets and an egress allowlist above that; a person approving every write and
  an eval gate above that; a security review only for the few apps that touch client matters and leave the company.
- **Eval gate with permission probes.** Golden questions with right answers, plus pairs of the same question from
  someone who may read the answer and someone who may not. A change ships with zero leaks and no team worse off.

## Results

<!-- results:start -->
### Every design on the same quarters

Same company, same questions, same model draws. "Exposed" counts responses that cited a document the asker cannot read, gave
an answer the asker may not know, or named a restricted document; each response counts once.

| Design | Answered right | Stale | Wrong | Exposed | Across a wall | Named a restricted doc | Expert h/week | Wrong to prospects | Copies fixed / bad edits | vs control plane (95% CI) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| People answer in Slack (today) | 80.1% | 154 | 79 | 0 | 0 | 0 | 110.4 | 63.3 | 0 / 0 | −18.2 pts [−18.9 pts, −17.5 pts] |
| One shared index, model answers | 86.8% | 574 | 216 | 2,056 | 897 | 16 | 5.4 | 28.5 | 0 / 0 | −11.5 pts [−12.6 pts, −10.5 pts] |
| Filter after ranking, list what was withheld | 88.5% | 355 | 172 | 1,722 | 0 | 1,721 | 9.9 | 23.7 | 0 / 0 | −9.8 pts [−11.1 pts, −8.4 pts] |
| Control plane | 98.3% | 16 | 3 | 0 | 0 | 0 | 9.6 | 1.3 | 41 / 3 | — |
| No owner or freshness metadata | 95.5% | 136 | 6 | 0 | 0 | 0 | 10.1 | 13.8 | 41 / 3 | −2.8 pts [−3.2 pts, −2.3 pts] |
| No citation check | 96.3% | 19 | 179 | 1 | 0 | 0 | 8.7 | 7.7 | 41 / 4 | −2.0 pts [−2.3 pts, −1.8 pts] |
| Model may not abstain | 98.3% | 16 | 9 | 1 | 0 | 0 | 9.5 | 1.3 | 41 / 3 | −0.0 pts [−0.0 pts, 0.0 pts] |
| Agent edits copies without approval | 98.4% | 7 | 5 | 0 | 0 | 0 | 9.5 | 1.2 | 120 / 77 | +0.1 pts [0.1 pts, 0.3 pts] |
| No edit proposals | 97.8% | 40 | 2 | 0 | 0 | 0 | 9.7 | 3.5 | 0 / 0 | −0.5 pts [−0.7 pts, −0.3 pts] |
| Cache shared across permissions, no egress check | 98.8% | 20 | 4 | 401 | 37 | 7 | 8.0 | 2.7 | 36 / 1 | +0.5 pts [0.3 pts, 0.6 pts] |

Reading the ablations: owner and freshness metadata, the citation check and approved edits each carry their weight;
letting the model abstain adds nothing once citations are checked, because unsupported answers are dropped either way.

### Eval gate on labelled history with permission probes

640 cases per quarter: past questions with their right answers, plus pairs of the same question from someone who
may read the answer and someone who may not. The current configuration gets 98.2% right with no leaks.

| Candidate change | Right | Leaks | Blocked | Why |
|---|---:|---:|---:|---|
| Answer cache shared across users (faster, cheaper) | 79.0% | 125 | 6 of 6 | 125 responses exposed documents the asker cannot read; sales: 98.4% → 93.8% right |
| Three passages instead of six (cheaper) | 95.0% | 0 | 6 of 6 | people: 100.0% → 96.6% right; legal: 100.0% → 95.1% right |
| Ten passages instead of six | 98.4% | 0 | 0 of 6 | passes |
| Drop owner and freshness metadata from the prompt | 95.8% | 0 | 6 of 6 | customer: 100.0% → 93.5% right; sales: 98.4% → 92.2% right |

### Guardrails for internal apps

48 internal apps a quarter; a quarter of builders understate what their app touches.

| Policy | Expected incidents | Sampled incidents | Review days | Median days to launch | Under-tiered apps |
|---|---:|---:|---:|---:|---:|
| Same light controls for every app | 4.35 | 4.67 | 0 | 2.3 | 0.0 |
| Full security review for every app | 0.68 | 0.50 | 480 | 12.3 | 0.0 |
| Tiers from what builders declare | 1.75 | 2.00 | 153 | 4.8 | 4.3 |
| Tiers from what the code calls (control plane) | 1.54 | 1.83 | 178 | 5.0 | 0.0 |
<!-- results:end -->

## What is simulated, and what is not

- **Simulated:** the company (1,000 people, documents, ethical walls, facts that change, copies that drift), the model
  (reads passages with realistic failure modes: picks a stale copy, misreads, makes things up when nothing answers),
  the experts who answer in Slack today, document owners, and internal apps with their incident risk. All rates are in
  `config/world.json`; change them and the numbers move.
- **Real:** access control, retrieval, the agent, citation and egress checks, edit proposals, guardrail tiers, the eval
  gate, the Slack handler with request signing, the HTTP API, the MCP server, the Claude client and the Terraform.
- **Held-out discipline.** Settings were tuned on dev seeds. Held-out quarters ran once; `reports/heldout.lock` holds
  the sha256 of the report and every file that produced it, and CI fails if any of them changes.

## Run it

```bash
npm ci
npm run typecheck && npm test
npm run dev                  # every design on the dev quarters; rewrites the README sections
npm run lock                 # verify the held-out lock (Node standard library only)
npm run serve                # HTTP + Slack events on :8740 (ANTHROPIC_API_KEY for Claude; offline reader otherwise)
curl -s localhost:8740/ask -H 'x-person-id: U001' -d '{"question":"What is the backup frequency?"}'
MCP_PERSON_ID=U005 npm run mcp   # MCP server over stdio, bound to one person
cd ui && npm ci && npm run dev   # dashboard
```

## Layout

```
src/core/     what ships: ACLs, BM25, retrieval, agent, knowledge proposals, guardrails, evals, Claude, Slack, HTTP, MCP
src/world/    the simulated company, model and internal apps (never imported by core)
src/lab/      designs, quarter runner, app and gate experiments, report, snapshot, CLI
infra/        Terraform: the service as a Lambda (web adapter) behind an HTTP API, secrets in Secrets Manager, logs with retention
docs/adr/     decisions and why
ui/           React dashboard over reports/*.json
```
