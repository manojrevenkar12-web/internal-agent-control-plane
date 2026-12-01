# Runbook

| Symptom | Check | Action |
|---|---|---|
| Someone saw something they should not | Response citations, `egress check blocked a citation` flags, cache settings | Treat as an incident: rotate cache, add the case as a permission probe, find which invariant broke. |
| Answers are stale | Cited doc's review date and owner; open proposals | Nudge the owner; if the source of truth is stale, the owning team updates it. |
| Many abstentions in one team | Golden-set score for that team; which sources are connected | Connect the missing source or fix its permissions mapping. |
| Claude errors or timeouts | Logs for retryable 429/5xx | Client retries with backoff; persistent failure falls back to "ask the owning team". |
| An app's declared and detected capabilities differ | `/apps/assess` mismatches | Return to the builder; the higher tier applies until fixed. |
