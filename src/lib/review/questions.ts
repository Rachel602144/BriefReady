import { contradictionOf } from './conflicts';
import { AMOUNT_CAN_MOVE_REASON, HEDGED_REASON } from './quoteMeaning';
import { CHECKLISTS, topicPriority, topicText } from './topics';
import type { Priority, ProjectType, ReviewConflict, ReviewPoint, ReviewQuestion, SuggestedQuestion } from './types';
import { findVagueWords } from './vagueWords';

const PRIORITY_ORDER: Record<Priority, number> = { critical: 0, important: 1, optional: 2 };

const ABOUT_AN_ESTIMATED_BUDGET = ['Yes, that is the most', 'It can go a little higher', 'It should be less'];
const ABOUT_AN_ESTIMATED_AMOUNT = ['Exactly that many', 'A few more', 'I will send the full list'];
const ABOUT_A_MOVING_BUDGET = ['Only the amount I wrote', 'Up to a quarter more', 'Up to double'];
/** "Yes, that is the most" means nothing without the amount. In the brief, these answers stand next to the client's words. */
export const NEEDS_THE_QUOTE: ReadonlySet<string> = new Set([...ABOUT_AN_ESTIMATED_BUDGET, ...ABOUT_AN_ESTIMATED_AMOUNT, ...ABOUT_A_MOVING_BUDGET]);

/** An AI question is used only if a client could really answer it: one question, three different short choices. */
function usableQuestion(suggested: SuggestedQuestion | undefined): SuggestedQuestion | null {
  if (!suggested) return null;
  const question = suggested.question.trim();
  const choices = suggested.choices.map((choice) => choice.trim()).filter(Boolean);
  const isAsked = question.endsWith('?') && question.length >= 8 && question.length <= 160;
  const areUsable = choices.length === 3 && choices.every((choice) => choice.length <= 60) && new Set(choices.map((choice) => choice.toLowerCase())).size === 3;
  const why = suggested.whyItMatters.trim();
  return isAsked && areUsable && why.length >= 8 && why.length <= 220 ? { ...suggested, question, choices, whyItMatters: why } : null;
}

export function writeQuestions(
  projectType: ProjectType, points: ReviewPoint[], conflicts: ReviewConflict[], suggested: SuggestedQuestion[],
): ReviewQuestion[] {
  const conflictQuestions: ReviewQuestion[] = conflicts
    .filter((conflict) => conflict.kind === 'contradiction')
    .map((conflict) => ({
      id: `question-${conflict.id}`, pointId: null, priority: 'critical',
      question: `You wrote “${conflict.quotes[0]!.text}” and also “${conflict.quotes[1]!.text}”. Which one is right?`,
      whyItMatters: 'Both cannot be true, and building the wrong one means doing the work twice.',
      choices: [conflict.quotes[0]!.text, conflict.quotes[1]!.text, 'Neither, I will explain'],
    }));

  const pointQuestions = points
    // A contradiction already has its own question, so its two sides do not get one each.
    .filter((point) => point.status !== 'confirmed' && !contradictionOf(point, conflicts))
    .map((point): ReviewQuestion => {
      if (point.reason === HEDGED_REASON) {
        return {
          id: `question-${point.id}`, pointId: point.id, priority: 'important',
          question: `You wrote “${point.quotes[0]!.text}”. Should this be part of the work now?`,
          whyItMatters: 'If you include it you may work for free, and if you skip it the client may feel cheated.',
          choices: ['Yes, include it now', 'Plan it for later', 'Leave it out'],
        };
      }
      if (point.topic === 'budget' && point.quotes[0] && point.reason === AMOUNT_CAN_MOVE_REASON) {
        return {
          id: `question-${point.id}`, pointId: point.id, priority: topicPriority(projectType, 'budget'),
          question: `You wrote “${point.quotes[0].text}”. What is the most you can spend?`, whyItMatters: point.reason,
          choices: ABOUT_A_MOVING_BUDGET,
        };
      }
      const estimate = point.status === 'unclear' ? point.quotes.find((quote) => /\d/.test(quote.text))?.text : undefined;
      if (estimate && (point.topic === 'budget' || point.topic === 'scope_size')) {
        const isBudget = point.topic === 'budget';
        return {
          id: `question-${point.id}`, pointId: point.id, priority: topicPriority(projectType, point.topic),
          question: isBudget ? `You wrote “${estimate}”. Is that the most you can spend?` : `You wrote “${estimate}”. What is the highest number I should plan for?`,
          whyItMatters: point.reason,
          choices: isBudget ? ABOUT_AN_ESTIMATED_BUDGET : ABOUT_AN_ESTIMATED_AMOUNT,
        };
      }
      const fromAi = usableQuestion(suggested.find((question) => question.topic === point.topic));
      const vague = point.quotes.map((quote) => findVagueWords(quote.text)[0]).find((match) => match?.word.topic === point.topic);
      const standard = topicText(projectType, point.topic);
      // The client's own words come first, so they see what the question is about.
      const saidBefore = point.status === 'unclear' && (point.topic === 'scope_size' || point.topic === 'launch_date') && point.quotes[0] ? `You wrote “${point.quotes[0].text}”. ` : '';
      const isOpenList = point.topic === 'deliverable' && point.status === 'unclear';
      const checklistPriority = CHECKLISTS[projectType].some((entry) => entry.topic === point.topic);
      return {
        id: `question-${point.id}`, pointId: point.id,
        priority: isOpenList ? 'critical' : checklistPriority ? topicPriority(projectType, point.topic) : 'important',
        question: fromAi?.question ?? vague?.word.question(vague.text) ?? `${saidBefore}${standard.question}`,
        whyItMatters: fromAi?.whyItMatters ?? vague?.word.consequence ?? standard.ifGuessed,
        choices: fromAi?.choices ?? vague?.word.choices ?? standard.choices,
      };
    });

  return [...conflictQuestions, ...pointQuestions]
    .map((question, position) => ({ question, position }))
    .sort((first, second) => PRIORITY_ORDER[first.question.priority] - PRIORITY_ORDER[second.question.priority] || first.position - second.position)
    .map(({ question }) => question);
}
