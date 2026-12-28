/** Everything BriefReady can find in, or miss from, a client's message. */
export const TOPIC_IDS = [
  'project_type', 'deliverable', 'scope_size', 'file_formats', 'duration',
  'main_job', 'feature', 'accounts', 'payments', 'delivery', 'integrations', 'languages', 'platforms',
  'constraint', 'look', 'budget', 'audience', 'finished_when', 'revisions', 'usage_rights',
  'data_source', 'hosting', 'launch_date', 'content_owner', 'approver', 'maintenance',
] as const;
export type TopicId = (typeof TOPIC_IDS)[number];

export const PROJECT_TYPES = [
  'website', 'online_store', 'mobile_app', 'web_app', 'design', 'video', 'marketing', 'automation', 'other',
] as const;
export type ProjectType = (typeof PROJECT_TYPES)[number];

export type PointStatus = 'confirmed' | 'unclear' | 'missing';
export type Priority = 'critical' | 'important' | 'optional';
export type PointCategory = 'deliverables' | 'features' | 'constraints' | 'dates' | 'responsibilities';

/** A piece of the client's own text. `text` is always cut from the original, never retyped. */
export interface QuoteSpan {
  start: number;
  end: number;
  text: string;
}

/** What a reader (the AI, or the built-in rules) suggests. Nothing here is trusted yet. */
export interface SuggestedPoint {
  topic: TopicId;
  label: string;
  quote: string;
  isVague: boolean;
  isExclusion: boolean;
  reason: string;
}

export interface SuggestedQuestion {
  topic: TopicId;
  question: string;
  whyItMatters: string;
  choices: string[];
}

export interface SuggestedConflict {
  firstQuote: string;
  secondQuote: string;
  explanation: string;
  isCertain: boolean;
}

export interface ReaderResult {
  projectType: ProjectType;
  points: SuggestedPoint[];
  questions: SuggestedQuestion[];
  conflicts: SuggestedConflict[];
}

export interface ReviewPoint {
  id: string;
  topic: TopicId;
  category: PointCategory;
  status: PointStatus;
  label: string;
  quotes: QuoteSpan[];
  /** Why it is unclear, or what happens if a missing point is guessed. Empty for confirmed points. */
  reason: string;
  isExclusion: boolean;
  foundBy: 'ai' | 'rules' | 'checklist';
}

export interface ReviewQuestion {
  id: string;
  /** The point this question settles, or null for a question about a conflict. */
  pointId: string | null;
  priority: Priority;
  question: string;
  whyItMatters: string;
  choices: string[];
}

export interface ReviewConflict {
  id: string;
  kind: 'contradiction' | 'concern';
  explanation: string;
  quotes: QuoteSpan[];
}

/** A suggestion the evidence check refused, kept so the user can see it. */
export interface BlockedSuggestion {
  label: string;
  claimedQuote: string;
  reason: string;
}

export interface ReviewEngine {
  mode: 'ai' | 'rules';
  model: string | null;
  /** Set when the AI was meant to run but did not. Plain words, safe to show. */
  fallbackReason: string | null;
  suggested: number;
  accepted: number;
  blocked: number;
}

export interface Review {
  request: string;
  projectType: ProjectType;
  points: ReviewPoint[];
  questions: ReviewQuestion[];
  conflicts: ReviewConflict[];
  blocked: BlockedSuggestion[];
  /** Parts of the message that try to give the AI orders. They are shown, never obeyed. */
  instructionAttempts: QuoteSpan[];
  engine: ReviewEngine;
}
