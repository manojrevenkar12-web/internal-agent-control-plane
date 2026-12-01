# 0004 Guardrails scale with blast radius

**Context.** Colleagues build internal apps in an afternoon. One security review for every app stalls them; one light
control set for every app lets the dangerous few through.

**Decision.** Score each app from data class, writes, egress and users, taking the riskier of the builder's
declaration and the APIs the code calls. The score picks a tier; the tier sets controls and review time.

**Consequence.** In the lab tiering cuts expected incidents to about a third of light-for-all, with about a third of the
review days of review-for-all. It is a trade-off, not free: review-for-all still has fewer incidents. Reading the
code instead of trusting the declaration removes every under-tiered app.
