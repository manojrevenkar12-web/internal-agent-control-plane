# 0002 The model reads, code decides

**Context.** A model picks the wrong copy, misreads a value, or answers when nothing answers.

**Decision.** The model returns JSON: an answer, citations, and what each passage said. Code keeps the answer only if a
cited passage we provided contains it, flags sources past their review date, and passes owner, canonical flag and
edit date to the model so it can prefer the source of truth.

**Consequence.** Without the citation check, wrong answers rise by two orders of magnitude; without metadata, stale
answers rise about eightfold. Letting the model abstain adds nothing once citations are checked.
