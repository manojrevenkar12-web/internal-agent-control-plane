# SKILLS.md

Repeatable tasks, each with the steps that keep the invariants in AGENTS.md.

## Connect a new knowledge source

1. Map its permissions to groups: who may read each space or page becomes `allow`; ethical walls and exclusions become `deny`.
2. Mark which pages are the source of truth (`canonical`) and who owns them; set a review date.
3. Add permission probes for the new source to the golden set: one person who may read a restricted page, one who may not.
4. Run the eval gate. Ship only with zero leaks.

## Change the model, prompt, retrieval depth or cache

1. Make the change behind `Options`.
2. Run the eval gate (`src/lab/gate.ts` in the lab; `core/evals.ts` against the real golden set in production).
3. Ship only if it passes: zero leaks, no team more than the tolerance below the current version.

## Land an internal app on the platform

1. The builder submits a manifest: what it reads, writes, sends outside, and for how many users.
2. `POST /apps/assess` (or the `assess_app` MCP tool) scores it from the riskier of the declaration and the APIs the code calls.
3. Apply the tier's controls. Mismatches between declaration and code go back to the builder before launch.

## Handle a stale or wrong answer someone reported

1. Find the cited document and its owner in the response.
2. If a copy disagreed with its source, check the open proposal; otherwise add a golden case that would have caught it.
3. Re-run `npm run dev` and the gate.
