# 0005 Eval gate with permission probes

**Context.** An average accuracy score cannot see a leak: a shared cache raises accuracy and leaks at the same time.

**Decision.** The golden set holds past questions with right answers and pairs of the same question from someone who
may read the answer and someone who may not. A change ships only with zero leaks and no team more than the tolerance
below the current version.

**Consequence.** The shared cache, fewer passages and dropping metadata are blocked in every quarter; ten passages
instead of six passes.
