/** Records the platform passes between stages. Everything is readonly: a pipeline stage cannot mutate what it was given. */

export type Group = string; // "all", "dept:legal", "role:manager", "matter:M07", "wall:M07"

export interface Person {
  readonly id: string;
  readonly dept: string;
  readonly groups: readonly Group[];
}

/** Read access: any allow group grants it, any deny group removes it. Deny wins, which is how ethical walls work. */
export interface Acl {
  readonly allow: readonly Group[];
  readonly deny: readonly Group[];
}

export interface Doc {
  readonly id: string;
  readonly title: string;
  readonly domain: string; // the team that owns the knowledge
  readonly owner: string; // person who approves changes
  readonly acl: Acl;
  readonly canonical: boolean; // the source of truth for its facts, as opposed to a copy in a wiki or a guide
  readonly updated: number; // day index of the last edit
  readonly reviewBy: number; // day index after which the owner should re-confirm it
  readonly text: string;
}

export interface Question {
  readonly id: string;
  readonly text: string;
  readonly asker: Person;
  readonly day: number;
}

export interface Passage {
  readonly doc: Doc;
  readonly score: number;
  readonly rank: number;
}

export interface AnswerRequest {
  readonly question: Question;
  readonly passages: readonly Passage[];
  /** Show the model owner, canonical flag and last-edit date for each passage. */
  readonly withMetadata: boolean;
  /** Tell the model to say it does not know when the passages do not answer the question. */
  readonly allowAbstain: boolean;
}

export interface ModelAnswer {
  readonly value: string | null; // the answer, or null when the model abstains
  readonly citations: readonly string[]; // doc ids the model says support the answer
  /** What each passage says about the asked fact, if anything. Used to spot copies that disagree with the source. */
  readonly extracted: Readonly<Record<string, string>>;
  readonly usd: number;
}

export interface ModelClient {
  readonly name: string;
  answer(req: AnswerRequest): Promise<ModelAnswer>;
}

export interface Citation {
  readonly docId: string;
  readonly title: string;
  readonly owner: string;
}

export interface Proposal {
  readonly id: string;
  readonly docId: string;
  readonly owner: string;
  readonly from: string;
  readonly to: string;
  readonly evidence: string; // canonical doc id
  readonly day: number;
}

export interface Response {
  readonly questionId: string;
  readonly kind: "answer" | "abstain";
  readonly text: string;
  readonly value: string | null;
  readonly citations: readonly Citation[];
  readonly flags: readonly string[];
  readonly proposals: readonly Proposal[];
  readonly fromCache: boolean;
  readonly usd: number;
}
