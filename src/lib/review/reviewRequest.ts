import { namesAPlace, saysWhereItIsUsed } from './claimCheck';
import { contradictionOf, findConflicts } from './conflicts';
import { checkSuggestion, type CheckedPoint } from './evidenceGate';
import { findInstructionAttempts, followsInstructionAttempt } from './instructionGuard';
import { writeQuestions } from './questions';
import { numbersIn, spansOverlap } from './quotes';
import { isLooseCount, readWithRules } from './rulesReader';
import { CHECKLISTS, MANY_PER_REQUEST, TOPIC_CATEGORY, topicText } from './topics';
import type { BlockedSuggestion, ProjectType, QuoteSpan, ReaderResult, Review, ReviewConflict, ReviewPoint, SuggestedPoint, TopicId } from './types';

export { MAX_REQUEST_LENGTH } from './limits';

export interface AiReading {
  result: ReaderResult;
  model: string;
}

interface CheckedSuggestions {
  accepted: CheckedPoint[];
  blocked: BlockedSuggestion[];
}

/** Runs the evidence check on every suggestion, and refuses text that gives orders to the AI. */
export function checkAll(message: string, suggested: SuggestedPoint[], foundBy: 'ai' | 'rules', ignored: QuoteSpan[]): CheckedSuggestions {
  const accepted: CheckedPoint[] = [];
  const blocked: BlockedSuggestion[] = [];
  for (const suggestion of suggested) {
    const result = checkSuggestion(message, suggestion, foundBy);
    if ('blocked' in result) blocked.push(result.blocked);
    else if (result.accepted.quotes.some((quote) => ignored.some((span) => spansOverlap(span, quote)))) {
      blocked.push({ label: suggestion.label, claimedQuote: suggestion.quote, reason: 'This text gives orders to the AI. It is not a project requirement.' });
    } else if (result.accepted.status === 'confirmed' && result.accepted.quotes.some((quote) => followsInstructionAttempt(message, quote, ignored))) {
      accepted.push({ ...result.accepted, status: 'unclear', isExclusion: false, reason: 'This sits next to text that gives orders to the AI. Check it with the client.' });
    } else accepted.push(result.accepted);
  }
  return { accepted, blocked };
}

const touches = (first: CheckedPoint, second: CheckedPoint) => first.quotes.some((a) => second.quotes.some((b) => spansOverlap(a, b)));

/** Joins what the AI and the rules found. When they disagree, the more careful label wins. */
function combine(aiPoints: CheckedPoint[], rulePoints: CheckedPoint[]): CheckedPoint[] {
  const kept: CheckedPoint[] = [];
  for (const point of [...aiPoints, ...rulePoints]) {
    const twin = kept.find((other) => other.topic === point.topic && touches(other, point));
    if (twin) {
      if (twin.status === 'confirmed' && point.status === 'unclear' && !twin.isExclusion) Object.assign(twin, point, { label: twin.label });
      continue;
    }
    const isInsideAiPoint = point.foundBy === 'rules' && point.topic === 'scope_size' && point.status === 'confirmed' && kept.some((other) => other.status === 'confirmed' && ['deliverable', 'feature'].includes(other.topic)
      && point.quotes.every((own) => other.quotes.some((quote) => quote.start <= own.start && quote.end >= own.end)));
    if (isInsideAiPoint) continue;
    const isCoveredFeature = point.foundBy === 'rules' && point.status === 'confirmed' && kept.some((other) => touches(other, point) && other.category === point.category
      && point.topic !== 'duration' && !(other.topic === 'project_type' && point.topic === 'scope_size'));
    const isInsideExclusion = !point.isExclusion && kept.some((other) => other.isExclusion && touches(other, point));
    if (isCoveredFeature || isInsideExclusion) continue;
    kept.push(point);
  }

  const result: CheckedPoint[] = [];
  const singleTopics = new Set(kept.map((point) => point.topic).filter((topic) => !MANY_PER_REQUEST.has(topic)));
  result.push(...kept.filter((point) => MANY_PER_REQUEST.has(point.topic)));
  for (const topic of singleTopics) {
    const sameTopic = kept.filter((point) => point.topic === topic);
    const confirmed = sameTopic.filter((point) => point.status === 'confirmed');
    if (confirmed.length > 0) {
      result.push(...confirmed.filter((point, position) => topic !== 'project_type' || position === 0));
      // "black and gold" settles the colours, but "modern" next to it is still open.
      // A second amount or date is never dropped either, because it may contradict the first.
      const settled = new Set(confirmed.flatMap((point) => point.quotes.flatMap((quote) => [...numbersIn(quote.text)])));
      const hasOtherNumber = (point: CheckedPoint) => point.quotes.some((quote) => [...numbersIn(quote.text)].some((number) => !settled.has(number)));
      const stillOpen = sameTopic.filter((point) => point.status !== 'confirmed' && (topic === 'look' || hasOtherNumber(point)));
      if (stillOpen.length === 0) continue;
      sameTopic.splice(0, sameTopic.length, ...stillOpen);
    }
    // "modern", "sleek" and "professional" are one open question about the look, not three.
    const [first, ...others] = sameTopic;
    result.push({ ...first!, quotes: [...first!.quotes, ...others.flatMap((point) => point.quotes)].sort((a, b) => a.start - b.start) });
  }
  return result;
}

function isCovered(topic: TopicId, points: CheckedPoint[]): boolean {
  if (points.some((point) => point.topic === topic && !point.isExclusion)) return true;
  const excludes = (pattern: RegExp) => points.some((point) => point.isExclusion && pattern.test(point.label));
  switch (topic) {
    case 'main_job': return points.some((point) => point.status === 'confirmed' && !point.isExclusion && ['feature', 'payments', 'delivery'].includes(point.topic));
    case 'scope_size': return points.some((point) => point.status === 'confirmed' && ['deliverable', 'feature'].includes(point.topic) && point.quotes.some((quote) => /\b\d+ (?:[a-z]+ ){0,2}[a-z]+s\b/i.test(quote.text)));
    case 'accounts': return excludes(/log ?in|account|sign/i);
    case 'payments': return excludes(/pay/i);
    default: return false;
  }
}

function missingPoints(projectType: ProjectType, points: CheckedPoint[]): CheckedPoint[] {
  return CHECKLISTS[projectType]
    .filter(({ topic }) => !isCovered(topic, points))
    .map(({ topic }) => {
      const text = topicText(projectType, topic);
      return { topic, category: TOPIC_CATEGORY[topic], status: 'missing', label: text.label, quotes: [], reason: text.ifGuessed, isExclusion: false, foundBy: 'checklist' };
    });
}

function withIds(points: CheckedPoint[]): ReviewPoint[] {
  const used = new Map<string, number>();
  return points.map((point) => {
    const count = (used.get(point.topic) ?? 0) + 1;
    used.set(point.topic, count);
    return { ...point, id: count === 1 ? point.topic : `${point.topic}-${count}` };
  });
}

/** Only these ship things to people. In a script, "put it in a Google sheet" is a feature and not a delivery. */
const SHIPS_THINGS: ReadonlySet<ProjectType> = new Set<ProjectType>(['online_store', 'website', 'mobile_app', 'web_app']);
const IS_A_LENGTH = /\d|\b(?:sec|min|hour|short|long|half)/i;
/**
 * A logo does not run anywhere. For design work, "on Instagram" says where it is used, and "a few options" is the size of the job,
 * whatever the AI files them under. Without this, the same words would be listed twice.
 */
function designTopic({ topic, quote, isExclusion }: SuggestedPoint): TopicId {
  if (isExclusion) return topic;
  if (['deliverable', 'feature', 'constraint', 'revisions'].includes(topic) && isLooseCount(quote)) return 'scope_size';
  if (['usage_rights', 'platforms', 'integrations', 'audience'].includes(topic) && namesAPlace(quote)) return 'file_formats';
  return ['constraint', 'feature'].includes(topic) && saysWhereItIsUsed(quote) ? 'file_formats' : topic;
}
/** Only videos have a length. An AI that files "quickly" under length means the deadline. */
function withRightTopics(reading: AiReading, projectType: ProjectType): ReaderResult {
  const meansDeadline = (topic: TopicId, words: string) => topic === 'duration' && (projectType !== 'video' || !IS_A_LENGTH.test(words));
  return {
    ...reading.result,
    points: reading.result.points.map((point) => {
      if (meansDeadline(point.topic, point.quote)) return { ...point, topic: 'launch_date' as const };
      if (projectType === 'design') return { ...point, topic: designTopic(point) };
      return point.topic === 'delivery' && !SHIPS_THINGS.has(projectType) ? { ...point, topic: 'feature' as const } : point;
    }),
    questions: reading.result.questions.map((question) => (projectType !== 'video' && question.topic === 'duration' ? { ...question, topic: 'launch_date' as const } : question)),
  };
}

/**
 * Turns a client's message into a review.
 * `aiReading` is null when the AI is not available, and the built-in rules do the reading instead.
 */
export function reviewRequest(message: string, aiReading: AiReading | null, fallbackReason: string | null = null): Review {
  const instructionAttempts = findInstructionAttempts(message);
  const aiType = aiReading?.result.projectType;
  const rules = readWithRules(message, aiType && aiType !== 'other' ? aiType : undefined);
  const fromRules = checkAll(message, rules.points, 'rules', instructionAttempts);
  const { projectType } = rules;
  const aiResult = aiReading ? withRightTopics(aiReading, projectType) : null;
  const fromAi = aiResult ? checkAll(message, aiResult.points, 'ai', instructionAttempts) : null;

  const found = combine(fromAi?.accepted ?? [], fromRules.accepted);
  const statusOrder = { confirmed: 0, unclear: 1, missing: 2 };
  const sortedPoints = withIds(
    [...found, ...missingPoints(projectType, found)]
      .map((point) => {
        // One name per topic, so the review, the questions and the brief all say the same thing.
        const usesTopicLabel = !MANY_PER_REQUEST.has(point.topic) && point.topic !== 'project_type' && point.topic !== 'main_job';
        return usesTopicLabel ? { ...point, label: labelFor(projectType, point) } : point;
      })
      .map((point, position) => ({ point, position }))
      .sort((first, second) => statusOrder[first.point.status] - statusOrder[second.point.status]
        || (first.point.quotes[0]?.start ?? first.position + 1e6) - (second.point.quotes[0]?.start ?? second.position + 1e6))
      .map(({ point }) => point),
  );
  const conflicts = findConflicts(message, found, aiResult?.conflicts ?? []).map((conflict, position) => ({ ...conflict, id: `conflict-${position + 1}` }));
  const points = sortedPoints.map((point) => withoutFalseCertainty(point, conflicts));
  const questions = writeQuestions(projectType, points, conflicts, aiResult?.questions ?? []);

  const blocked = fromAi?.blocked ?? [];
  return {
    request: message, projectType, points, questions, conflicts, blocked, instructionAttempts,
    engine: {
      mode: aiReading ? 'ai' : 'rules', model: aiReading?.model ?? null, fallbackReason: aiReading ? null : fallbackReason,
      suggested: aiReading?.result.points.length ?? rules.points.length,
      accepted: fromAi?.accepted.length ?? fromRules.accepted.length,
      blocked: blocked.length,
    },
  };
}

/** Two statements that contradict each other cannot both be Confirmed, even though the client wrote both. */
function withoutFalseCertainty(point: ReviewPoint, conflicts: ReviewConflict[]): ReviewPoint {
  if (point.status !== 'confirmed') return point;
  const contradiction = contradictionOf(point, conflicts);
  if (!contradiction) return point;
  const other = contradiction.quotes.find((quote) => !point.quotes.some((own) => spansOverlap(own, quote)));
  return { ...point, status: 'unclear', reason: other ? `The client also wrote “${other.text}”, so this is not settled.` : contradiction.explanation };
}

const IS_A_FILE_TYPE = /\b(?:png|jpe?g|svg|pdf|psd|eps|mp4|vector|editable|formats?|files?)\b/i;
const UNIT_LABELS: [RegExp, string][] = [
  [/page/i, 'Page count'], [/screen/i, 'Number of screens'], [/post|article/i, 'Number of posts'], [/product/i, 'Number of products'],
  [/video|reel|clip/i, 'Number of videos'], [/design|option|concept|logo|flyer|poster|banner/i, 'Number of designs'],
];

function labelFor(projectType: ProjectType, point: CheckedPoint): string {
  if (point.topic === 'scope_size' && point.quotes.length > 0) {
    const label = UNIT_LABELS.find(([pattern]) => pattern.test(point.quotes[0]!.text))?.[1];
    if (label) return label;
  }
  if (point.topic === 'file_formats' && point.quotes.some((quote) => IS_A_FILE_TYPE.test(quote.text))) return 'File formats';
  return topicText(projectType, point.topic).label;
}
