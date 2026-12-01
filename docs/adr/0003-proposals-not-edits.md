# 0003 The agent proposes edits; owners decide

**Context.** Copies of facts in wikis, guides and FAQs drift when the source changes. An agent that reads both can see
the drift, and could fix it.

**Decision.** When a copy disagrees with exactly one source of truth the agent read, it proposes the source's value to
the copy's owner. Nothing changes until the owner approves; a source of truth is never edited by the agent.

**Consequence.** Approved proposals fix most stale copies the agent sees with a handful of bad edits a quarter.
Auto-applying fixes more and breaks dozens of copies, because extraction errors become edits.
