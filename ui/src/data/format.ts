export const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`;
export const n0 = (x: number) => Math.round(x).toLocaleString("en-US");
export const DEPT: Record<string, string> = { security: "Security", legal: "Legal", sales: "Sales", product: "Product", engineering: "Engineering",
  people: "People", finance: "Finance", customer: "Customer Success", marketing: "Marketing", it: "IT", exec: "Leadership" };
export const LABEL: Record<string, string> = {
  STATUS_QUO: "People answer in Slack (today)", NAIVE_RAG: "One shared index, model answers", POST_FILTER: "Filter after ranking, list what was withheld",
  PLATFORM: "Control plane", A1_NO_METADATA: "No owner or freshness metadata", A2_NO_CITATION_CHECK: "No citation check", A3_NO_ABSTAIN: "Model may not abstain",
  A4_AUTO_EDITS: "Agent edits copies without approval", A5_NO_EDITS: "No edit proposals", A6_SHARED_CACHE: "Cache shared across permissions",
};
export const GROUP = (g: string) => g === "all" ? "everyone" : g.replace("dept:", "").replace("role:", "").replace("matter:", "on matter ").replace("wall:", "walled from ");
