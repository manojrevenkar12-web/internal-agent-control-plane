/** Vocabulary for the simulated company: what each team knows, who may read it, and how people ask about it. */

export type Level = "all" | "dept" | "manager" | "exec";
export type Kind =
  | "vendor" | "date" | "duration" | "freq" | "money" | "percent" | "number" | "version" | "region" | "person"
  | "email" | "cipher" | "policy" | "law" | "size" | "model" | "color" | "hours" | "city" | "firm";

export const SUBJECTS: Record<string, [string, Kind, Level][]> = {
  security: [
    ["penetration test vendor", "vendor", "all"], ["SOC 2 Type II report date", "date", "all"], ["customer data retention period", "duration", "all"],
    ["encryption standard at rest", "cipher", "all"], ["incident notification window", "duration", "all"], ["backup frequency", "freq", "all"],
    ["critical patch window", "duration", "dept"], ["ISO 27001 certification body", "vendor", "all"], ["bug bounty platform", "vendor", "dept"],
    ["data residency region", "region", "all"], ["MFA requirement", "policy", "all"], ["security contact address", "email", "all"],
  ],
  legal: [
    ["standard contract governing law", "law", "all"], ["DPA template version", "version", "all"], ["NDA approval owner", "person", "all"],
    ["liability cap in the MSA", "money", "dept"], ["subprocessor notice period", "duration", "all"], ["e-signature provider", "vendor", "all"],
  ],
  sales: [
    ["enterprise list price per seat", "money", "dept"], ["maximum discount without approval", "percent", "dept"], ["standard payment terms", "duration", "all"],
    ["pilot length", "duration", "all"], ["renewal uplift cap", "percent", "dept"], ["deal desk contact", "person", "all"], ["minimum seat count", "number", "dept"],
    ["partner referral fee", "percent", "dept"],
  ],
  product: [
    ["Word add-in release date", "date", "all"], ["supported file size limit", "size", "all"], ["tabular review row limit", "number", "all"],
    ["default model for drafting", "model", "dept"], ["agent workflow beta customer count", "number", "dept"], ["research roadmap owner", "person", "all"],
    ["supported languages count", "number", "all"], ["public API rate limit", "number", "all"],
  ],
  engineering: [
    ["on-call rotation length", "duration", "all"], ["deploy freeze start date", "date", "all"], ["primary cloud region", "region", "all"],
    ["staging database version", "version", "dept"], ["CI pipeline timeout", "duration", "dept"], ["search error budget", "percent", "dept"],
    ["code review approvals required", "number", "all"], ["tier one incident commander", "person", "all"],
  ],
  people: [
    ["parental leave length", "duration", "all"], ["home office allowance", "money", "all"], ["L5 salary band", "money", "manager"],
    ["performance review cycle", "freq", "all"], ["relocation package cap", "money", "manager"], ["learning budget per year", "money", "all"],
    ["probation period", "duration", "all"], ["equity refresh rule", "policy", "manager"],
  ],
  finance: [
    ["expense approval limit", "money", "all"], ["London travel per diem", "money", "all"], ["fiscal year end", "date", "all"],
    ["cash runway in months", "number", "exec"], ["corporate card provider", "vendor", "all"], ["supplier invoice payment terms", "duration", "dept"],
    ["next board meeting date", "date", "exec"], ["external audit firm", "vendor", "all"],
  ],
  customer: [
    ["priority one support SLA", "duration", "all"], ["onboarding program length", "duration", "all"], ["customer health score threshold", "number", "dept"],
    ["escalation manager", "person", "all"], ["training session format", "policy", "all"], ["renewal risk review cadence", "freq", "dept"],
  ],
  marketing: [
    ["brand primary color", "color", "all"], ["conference budget", "money", "dept"], ["webinar platform", "vendor", "all"],
    ["press contact", "person", "all"], ["event sponsorship owner", "person", "all"], ["newsletter cadence", "freq", "all"],
  ],
  it: [
    ["laptop refresh cycle", "duration", "all"], ["password manager", "vendor", "all"], ["VPN provider", "vendor", "all"],
    ["device encryption tool", "vendor", "all"], ["IT helpdesk hours", "hours", "all"], ["software request turnaround", "duration", "all"],
  ],
  exec: [
    ["next fundraising target", "money", "exec"], ["board size", "number", "exec"], ["leadership offsite location", "city", "exec"],
  ],
};

export const MATTER_SUBJECTS: [string, Kind][] = [
  ["settlement authority", "money"], ["lead counsel", "person"], ["filing deadline", "date"], ["opposing counsel", "firm"],
];

export const QUALIFIERS: Record<string, string[]> = {
  security: ["", " for EU customers", " for US customers"],
  legal: ["", " for EU customers", " for US customers", " for APAC customers"],
  sales: ["", " in North America", " in EMEA"],
  product: ["", " for the web app"],
  engineering: ["", " for the EU stack"],
  people: ["", " in Sweden", " in the UK"],
  finance: ["", " for the US entity"],
  customer: ["", " for enterprise accounts"],
  marketing: [""],
  it: ["", " for contractors"],
  exec: [""],
};

export const SYNONYMS: Record<string, string> = {
  vendor: "provider", period: "duration", frequency: "cadence", window: "deadline", test: "assessment", limit: "cap",
  owner: "person responsible", contact: "person to ask", length: "duration", requirement: "rule", date: "day",
  allowance: "stipend", budget: "spend", provider: "supplier", standard: "algorithm", cycle: "schedule", region: "location",
  approval: "sign-off", terms: "conditions", count: "number", version: "release",
};

export const DEPT_NAMES: Record<string, string> = {
  security: "Security", legal: "Legal", sales: "Sales", product: "Product", engineering: "Engineering", people: "People",
  finance: "Finance", customer: "Customer Success", marketing: "Marketing", it: "IT", exec: "Leadership",
};

export const FILLER = [
  "This page is maintained by the {team} team and reviewed regularly.", "Ask in #{dept}-help if something here looks wrong.",
  "Exceptions need written approval from the page owner.", "Related policies are linked from the {team} handbook.",
  "Changes take effect from the start of the next month unless stated otherwise.", "Customers ask about this during security reviews and renewals.",
  "Use the latest version of the template when sharing externally.", "Numbers here apply to all regions unless a region is named.",
  "For historical values see the change log at the bottom of the page.", "Escalations follow the standard process for the {team} team.",
];

const FIRST = ["Astrid", "Erik", "Maja", "Johan", "Sara", "Oskar", "Elin", "Viktor", "Lina", "Gustav", "Hanna", "Nils", "Ida", "Axel", "Klara", "Emil", "Freja", "Lukas", "Saga", "Hugo", "Priya", "Daniel", "Aisha", "Tom", "Mei", "Carlos", "Nora", "Ben"];
const LAST = ["Lindqvist", "Berg", "Nyström", "Holm", "Sandberg", "Ek", "Wallin", "Forsberg", "Lund", "Hedlund", "Sjöberg", "Engström", "Okafor", "Patel", "Chen", "Moreno", "Fischer", "Novak", "Kowalski", "Haddad"];
const VENDORS = ["Northwind Labs", "Fabrikam Security", "Contoso Assurance", "Tailspin Partners", "Litware", "Adatum", "Proseware", "Wingtip Systems", "Lamna", "Trey Research", "Woodgrove", "Alpine Assurance", "Coho Systems", "Relecloud", "Datum Advisory", "VanArsdel", "Humongous Audit", "Blue Fjord", "Graphite Works", "Kestrel"];
const FIRMS = ["Hallberg & Rydell", "Ashworth Lane", "Morrow Keane", "Strand Vik", "Pemberton Hale", "Lindgren Bauer", "Okoro Price", "Castell Dunn"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function value(kind: Kind, r: () => number): string {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)] as T;
  const n = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
  switch (kind) {
    case "vendor": return pick(VENDORS);
    case "firm": return pick(FIRMS);
    case "date": return `${n(1, 28)} ${pick(MONTHS)} ${n(2026, 2028)}`;
    case "duration": return `${n(2, 400)} days`;
    case "freq": return pick(["daily", "every 6 hours", "weekly", "twice a year", "quarterly", "monthly", "every 4 hours", "every 2 weeks"]);
    case "money": return `EUR ${n(1, 900) * 50}`;
    case "percent": return `${n(2, 45)}%`;
    case "number": return `${n(3, 5000)}`;
    case "version": return `v${n(1, 9)}.${n(0, 19)}`;
    case "region": return pick(["eu-north-1", "eu-west-1", "us-east-1", "eu-central-1", "ap-southeast-2", "us-west-2", "eu-west-2"]);
    case "person": return `${pick(FIRST)} ${pick(LAST)}`;
    case "email": return `${pick(["security", "trust", "secops", "privacy", "incident"])}-${n(10, 99)}@corp.example`;
    case "cipher": return pick(["AES-256-GCM", "AES-128-GCM", "ChaCha20-Poly1305", "AES-256-XTS"]);
    case "policy": return pick(["required for all staff", "required for admins only", "hardware keys only", "authenticator app or hardware key", "in person only", "remote first", "annual grants only", "case by case"]);
    case "law": return pick(["Swedish law", "English law", "New York law", "Delaware law", "German law", "Irish law"]);
    case "size": return `${n(5, 500)} MB`;
    case "model": return pick(["Claude Sonnet", "Claude Opus", "GPT-4.1", "Mistral Large", "Gemini Pro"]);
    case "color": return `#${n(0, 0xffffff).toString(16).padStart(6, "0").toUpperCase()}`;
    case "hours": return pick(["08:00-18:00 CET", "07:00-19:00 CET", "09:00-17:00 CET", "24/7"]);
    case "city": return pick(["Lisbon", "Reykjavik", "Kraków", "Tallinn", "Bergen", "Porto", "Turin"]);
  }
}
