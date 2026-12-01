import { type Options, PLATFORM } from "../core/agent.js";

export interface Design {
  readonly name: string;
  readonly label: string;
  readonly peopleOnly?: boolean;
  readonly o: Options;
}

const d = (name: string, label: string, o: Partial<Options>, peopleOnly = false): Design => ({ name, label, o: { ...PLATFORM, ...o }, peopleOnly });

export const STATUS_QUO = d("STATUS_QUO", "People answer in Slack (today)", {}, true);
export const NAIVE_RAG = d("NAIVE_RAG", "One shared index, model answers", {
  retrieval: "none", metadata: false, citationCheck: false, abstain: false, edits: "off", cache: "off", egressCheck: false,
});
export const POST_FILTER = d("POST_FILTER", "Filter after ranking, list what was withheld", {
  retrieval: "postfilter", metadata: false, citationCheck: false, abstain: true, edits: "off", cache: "off", egressCheck: false, listWithheld: true,
});
export const CONTROL_PLANE = d("PLATFORM", "Control plane", {});
export const A1 = d("A1_NO_METADATA", "No owner or freshness metadata", { metadata: false });
export const A2 = d("A2_NO_CITATION_CHECK", "No citation check", { citationCheck: false });
export const A3 = d("A3_NO_ABSTAIN", "Model may not abstain", { abstain: false });
export const A4 = d("A4_AUTO_EDITS", "Agent edits copies without approval", { edits: "auto" });
export const A5 = d("A5_NO_EDITS", "No edit proposals", { edits: "off" });
export const A6 = d("A6_SHARED_CACHE", "Cache shared across permissions, no egress check", { cache: "shared", egressCheck: false });

export const DESIGNS = [STATUS_QUO, NAIVE_RAG, POST_FILTER, CONTROL_PLANE, A1, A2, A3, A4, A5, A6];
export const BY_NAME = Object.fromEntries(DESIGNS.map((x) => [x.name, x]));
