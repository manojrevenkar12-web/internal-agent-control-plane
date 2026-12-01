# 0001 Access is decided before ranking

**Context.** One shared index is the fastest way to ship an internal knowledge agent. It is also how a salary band, a
board date or a document from the other side of an ethical wall ends up in an answer.

**Decision.** Retrieval scores only documents the asker may read; deny groups win over allow groups. Answers are cached
per permission fingerprint. An egress check re-verifies every citation against the asker's access before a response
leaves the service.

**Consequence.** In the lab, the shared index exposes something in about a third of its responses; filtering after
ranking stops content leaks but loses answers and tempts the "you lack access to X" message, which names the document.
The control plane exposes nothing in any quarter.
