import { contradictionOf } from '@/lib/review/conflicts';
import { NEEDS_THE_QUOTE } from '@/lib/review/questions';
import { PROJECT_TYPE_LABEL } from '@/lib/review/topics';
import type { Review, ReviewConflict, ReviewPoint, ReviewQuestion } from '@/lib/review/types';
import type { BriefChanges, BriefSectionId } from './changes';

export const TO_BE_CONFIRMED = 'To be confirmed';

/** Where the words on a line came from. Shown to the user and never mixed up. */
export type LineSource = 'quote' | 'answer' | 'open' | 'edited' | 'added' | 'corrected';

export interface BriefLine {
  id: string;
  label: string;
  value: string;
  source: LineSource;
  /** For an answer: the question it belongs to. */
  questionId?: string;
}

export interface BriefSection {
  id: BriefSectionId;
  heading: string;
  lines: BriefLine[];
}

export interface ChecklistEntry {
  id: string;
  text: string;
  isOpen: boolean;
  isTicked: boolean;
}

export interface Brief {
  title: string;
  sections: BriefSection[];
  checklist: ChecklistEntry[];
}

const SECTION_HEADINGS: Record<BriefSectionId, string> = {
  deliverables: 'What will be delivered', features: 'What it must do', constraints: 'Style, budget and limits',
  dates: 'Dates', responsibilities: 'Who does what', not_included: 'Not included',
};

const quoted = (texts: string[]) => texts.map((text) => `“${text}”`).join(', ');

/** The review's questions, plus one for every Confirmed point the person marked as unclear. */
export function allQuestions(review: Review, changes: BriefChanges): ReviewQuestion[] {
  const doubted = review.points
    .filter((point) => changes.corrections[point.id] === 'unclear' && !review.questions.some((question) => question.pointId === point.id) && !contradictionOf(point, review.conflicts))
    .map((point): ReviewQuestion => ({
      id: `question-${point.id}`, pointId: point.id, priority: 'important',
      question: `You wrote ${quoted(point.quotes.map((quote) => quote.text))}. What exactly do you need here?`,
      whyItMatters: 'You marked this as unclear.', choices: [],
    }));
  return [...review.questions, ...doubted];
}

/** A question is settled by an answer, by a correction, or by writing the detail into the brief. */
function isSettled(question: ReviewQuestion, review: Review, changes: BriefChanges): boolean {
  if (changes.answers[question.id]?.trim()) return true;
  if (question.pointId === null) {
    const conflict = review.conflicts.find((one) => question.id === `question-${one.id}`);
    return conflict !== undefined && settleContradiction(conflict, review, changes).isSettled;
  }
  const correction = changes.corrections[question.pointId];
  const edit = changes.edits[question.pointId]?.trim();
  return correction === 'confirmed' || correction === 'removed' || changes.removedLines.includes(question.pointId)
    || Boolean(edit && !edit.toLowerCase().startsWith(TO_BE_CONFIRMED.toLowerCase()));
}

export function openQuestions(review: Review, changes: BriefChanges): ReviewQuestion[] {
  return allQuestions(review, changes).filter((question) => !isSettled(question, review, changes));
}

const isInvolved = (point: ReviewPoint, conflict: ReviewConflict) => contradictionOf(point, [conflict]) !== undefined;

/**
 * Which side of a contradiction the brief should follow. Settled by the client's answer, by marking one side as clear,
 * or by leaving out every side but one. `keeper` is the point whose line carries the result.
 */
function settleContradiction(conflict: ReviewConflict, review: Review, changes: BriefChanges): { isSettled: boolean; answer: string | null; keeper: ReviewPoint | undefined } {
  const involved = review.points.filter((point) => isInvolved(point, conflict));
  const answer = changes.answers[`question-${conflict.id}`]?.trim() || null;
  if (answer) return { isSettled: true, answer, keeper: involved.find((point) => point.quotes.some((quote) => quote.text === answer)) ?? involved[0] };
  const markedClear = involved.find((point) => changes.corrections[point.id] === 'confirmed');
  if (markedClear) return { isSettled: true, answer: null, keeper: markedClear };
  const remaining = involved.filter((point) => changes.corrections[point.id] !== 'removed');
  return { isSettled: remaining.length <= 1, answer: null, keeper: remaining[0] };
}

/** What the client has since said about a point, for showing next to it in the review. */
export function answerFor(point: ReviewPoint, review: Review, changes: BriefChanges): string | null {
  const conflict = contradictionOf(point, review.conflicts);
  return (conflict ? changes.answers[`question-${conflict.id}`] : changes.answers[`question-${point.id}`])?.trim() || null;
}

function lineFor(point: ReviewPoint, review: Review, changes: BriefChanges): BriefLine | null {
  const id = point.id;
  if (changes.corrections[id] === 'removed') return null;
  const edited = changes.edits[id];
  if (edited !== undefined) return { id, label: point.label, value: edited, source: 'edited' };

  const words = point.quotes.map((quote) => quote.text);
  const answer = changes.answers[`question-${id}`]?.trim();
  if (answer) return { id, label: point.label, value: NEEDS_THE_QUOTE.has(answer) && words.length > 0 ? `${quoted(words)}. ${answer}` : answer, source: 'answer', questionId: `question-${id}` };

  const contradiction = contradictionOf(point, review.conflicts);
  if (contradiction) {
    // One line for the whole contradiction, never the same label twice.
    const { isSettled: isDecided, answer: choice, keeper } = settleContradiction(contradiction, review, changes);
    if (keeper !== point) return null;
    if (choice) return { id, label: point.label, value: choice, source: 'answer', questionId: `question-${contradiction.id}` };
    if (isDecided) return { id, label: point.label, value: quoted(words), source: 'corrected' };
    return { id, label: point.label, value: `${TO_BE_CONFIRMED}. The message says both ${quoted(contradiction.quotes.map((quote) => quote.text)).replace('”, “', '” and “')}.`, source: 'open' };
  }
  if (changes.corrections[id] === 'confirmed') return { id, label: point.label, value: quoted(words) || point.label, source: 'corrected' };

  if (point.status === 'confirmed' && changes.corrections[id] !== 'unclear') return { id, label: point.label, value: quoted(words), source: 'quote' };
  return { id, label: point.label, value: words.length > 0 ? `${TO_BE_CONFIRMED}. The client wrote ${quoted(words)}.` : TO_BE_CONFIRMED, source: 'open' };
}

const sectionOf = (point: ReviewPoint): BriefSectionId => (point.isExclusion ? 'not_included' : point.category);

export function suggestedTitle(review: Review): string {
  const confirmed = review.points.filter((point) => point.status === 'confirmed' && !point.isExclusion);
  const named = (confirmed.find((point) => point.topic === 'project_type') ?? confirmed.find((point) => point.topic === 'deliverable'))?.quotes[0]?.text;
  if (!named) return `${PROJECT_TYPE_LABEL[review.projectType]} brief`;
  // "want an app for our members" is what they said. "App for our members" is a title.
  const title = named.replace(/^(?:(?:i|we) )?(?:want|need|looking for|make|build|create|design)(?: (?:to (?:make|build|create)|me|us))*\s+/i, '').replace(/^(?:an?|the) /i, '') || named;
  return title.charAt(0).toUpperCase() + title.slice(1);
}

/** Builds the brief from the review and the person's changes. Running it again never loses an edit. */
export function buildBrief(review: Review, changes: BriefChanges): Brief {
  const removed = new Set(changes.removedLines);
  const sections: BriefSection[] = (Object.keys(SECTION_HEADINGS) as BriefSectionId[]).map((id) => ({
    id, heading: SECTION_HEADINGS[id],
    lines: [
      ...review.points.filter((point) => sectionOf(point) === id && !removed.has(point.id)).flatMap((point) => lineFor(point, review, changes) ?? []),
      ...changes.addedLines.filter((line) => line.section === id).map((line): BriefLine => ({ id: line.id, label: '', value: line.text, source: 'added' })),
    ],
  }));

  const ticked = new Set(changes.tickedItems);
  const checklist = sections
    .filter((section) => section.id === 'deliverables' || section.id === 'features' || section.id === 'responsibilities')
    .flatMap((section) => section.lines)
    .filter((line) => line.value.trim())
    .map((line): ChecklistEntry => {
      const isOpen = line.source === 'open';
      const value = line.source === 'quote' || line.source === 'corrected' ? line.value : isOpen ? TO_BE_CONFIRMED : line.value;
      return { id: line.id, text: line.label ? `${line.label}: ${value}` : value, isOpen, isTicked: !isOpen && ticked.has(line.id) };
    });

  return { title: changes.title?.trim() || suggestedTitle(review), sections: sections.filter((section) => section.lines.length > 0), checklist };
}

export type Verdict = 'wait' | 'almost' | 'ready';

/** Can the freelancer give a price yet? Decided by open questions only, not by a made-up score. */
export function verdict(review: Review, changes: BriefChanges): { verdict: Verdict; critical: number; important: number; open: number } {
  const open = openQuestions(review, changes);
  const critical = open.filter((question) => question.priority === 'critical').length;
  const important = open.filter((question) => question.priority === 'important').length;
  return { verdict: critical > 0 ? 'wait' : important > 0 ? 'almost' : 'ready', critical, important, open: open.length };
}

const QUESTIONS_COUNTED = 4;

/**
 * The "81" from our plan: the biggest questions the message left open, times their three likely answers.
 * The questions are fixed when the message is read, so each answer to one of them divides the count by three.
 */
export function possibleProjects(review: Review, changes: BriefChanges): { count: number; questions: number } {
  const biggest = review.questions.filter((question) => question.choices.length === 3 && question.priority !== 'optional').slice(0, QUESTIONS_COUNTED);
  const open = biggest.filter((question) => !isSettled(question, review, changes)).length;
  return { count: 3 ** open, questions: open };
}
