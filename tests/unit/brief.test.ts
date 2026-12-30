import { describe, expect, it } from 'vitest';
import { buildBrief, openQuestions, possibleProjects, suggestedTitle, TO_BE_CONFIRMED, verdict } from '@/lib/brief/buildBrief';
import { type BriefChanges, NO_CHANGES } from '@/lib/brief/changes';
import { briefAsMarkdown, briefAsText, questionsAsMessage } from '@/lib/brief/exportBrief';
import { contradictionOf } from '@/lib/review/conflicts';
import { reviewRequest } from '@/lib/review/reviewRequest';
import { evidenceHolds, reviewSchema } from '@/lib/review/reviewSchema';
import { TEST_REQUESTS } from '../requests/testRequests';

const bakery = reviewRequest('I need a modern website for my bakery. 5 pages. Need it quickly.', null);
const line = (brief: ReturnType<typeof buildBrief>, id: string) => brief.sections.flatMap((section) => section.lines).find((entry) => entry.id === id);

describe('the brief', () => {
  it('states confirmed points in the client’s words and leaves the rest open', () => {
    const brief = buildBrief(bakery, NO_CHANGES);
    expect(brief.title).toBe('Website for my bakery');
    expect(line(brief, 'scope_size')).toMatchObject({ value: '“5 pages”', source: 'quote' });
    expect(line(brief, 'look')?.value).toBe(`${TO_BE_CONFIRMED}. The client wrote “modern”.`);
    expect(line(brief, 'budget')?.value).toBe(TO_BE_CONFIRMED);
  });
  it('never presents an open point as settled, for all 30 test requests', () => {
    for (const test of TEST_REQUESTS) {
      const review = reviewRequest(test.message, null);
      const brief = buildBrief(review, NO_CHANGES);
      for (const point of review.points.filter((entry) => entry.status !== 'confirmed')) {
        const shown = line(brief, point.id);
        // The two sides of a contradiction share one line, so one of them has none of its own.
        if (shown) expect(shown.value.startsWith(TO_BE_CONFIRMED)).toBe(true);
        else expect(contradictionOf(point, review.conflicts)).toBeDefined();
      }
    }
  });
  it('takes the client’s answer, keeps edits, and never changes the review', () => {
    const before = structuredClone(bakery);
    const changes = { ...NO_CHANGES, answers: { 'question-look': 'Clean and minimal' }, edits: { scope_size: '5 pages and a menu' }, addedLines: [{ id: 'added-1', section: 'features' as const, text: 'Cake photos' }] };
    const brief = buildBrief(bakery, changes);
    expect(line(brief, 'look')).toMatchObject({ value: 'Clean and minimal', source: 'answer' });
    expect(line(brief, 'scope_size')).toMatchObject({ value: '5 pages and a menu', source: 'edited' });
    expect(line(brief, 'added-1')).toMatchObject({ source: 'added' });
    expect(bakery).toEqual(before);
    // "Yes, that is the most" says nothing on its own, so the amount it is about stays next to it.
    const logo = reviewRequest('I need a logo for my cafe. Budget is around 8k.', null);
    expect(line(buildBrief(logo, { ...NO_CHANGES, answers: { 'question-budget': 'Yes, that is the most' } }), 'budget')).toMatchObject({ value: '“Budget is around 8k”. Yes, that is the most', source: 'answer' });
  });
  it('keeps a contradiction open until the client answers', () => {
    const salon = reviewRequest('I want a single page website for my salon. It should have 5 pages.', null);
    const open = buildBrief(salon, NO_CHANGES);
    expect(line(open, 'scope_size')).toMatchObject({ source: 'open' });
    const conflictQuestion = salon.questions[0]!;
    expect(conflictQuestion.priority).toBe('critical');
    const settled = buildBrief(salon, { ...NO_CHANGES, answers: { [conflictQuestion.id]: '5 pages' } });
    const pageLines = settled.sections.flatMap((section) => section.lines).filter((entry) => entry.id.startsWith('scope_size'));
    expect(pageLines).toHaveLength(1);
    expect(pageLines[0]).toMatchObject({ value: '5 pages', source: 'answer' });
  });
  it('does not let an open item be ticked off', () => {
    const brief = buildBrief(bakery, { ...NO_CHANGES, tickedItems: ['scope_size', 'content_owner'] });
    expect(brief.checklist.find((entry) => entry.id === 'scope_size')?.isTicked).toBe(true);
    expect(brief.checklist.find((entry) => entry.id === 'content_owner')).toMatchObject({ isOpen: true, isTicked: false });
  });
});

describe('81 to 1', () => {
  it('drops with every answer to one of the four biggest questions', () => {
    let changes = NO_CHANGES;
    const counts = [possibleProjects(bakery, changes).count];
    while (openQuestions(bakery, changes).some((question) => question.priority !== 'optional')) {
      const next = openQuestions(bakery, changes)[0]!;
      changes = { ...changes, answers: { ...changes.answers, [next.id]: next.choices[0]! } };
      counts.push(possibleProjects(bakery, changes).count);
    }
    expect(counts.slice(0, 5)).toEqual([81, 27, 9, 3, 1]);
    expect(counts.slice(5).every((count) => count === 1)).toBe(true);
    expect(verdict(bakery, NO_CHANGES).verdict).toBe('wait');
    expect(verdict(bakery, changes).verdict).toBe('ready');
  });
});

describe('copying', () => {
  it('writes a message the client can answer', () => {
    const text = questionsAsMessage(bakery.questions);
    expect(text).toContain(`check ${bakery.questions.length} things`);
    expect(text).toContain('1. You wrote “quickly”. When do you need it live?\n   a) Within 1 week');
  });
  it('copies the brief as text and as Markdown', () => {
    const brief = buildBrief(bakery, NO_CHANGES);
    expect(briefAsText(brief, bakery.questions)).toContain('- Page count: “5 pages”');
    expect(briefAsText(brief, bakery.questions)).toContain('[ ] Photos and text: To be confirmed');
    expect(briefAsMarkdown({ ...brief, title: 'A *bold* <script> title' }, [])).toContain('# A \\*bold\\* \\<script\\> title');
  });
});

describe('saved reviews', () => {
  it('accepts a real review and refuses one that was changed by hand', () => {
    expect(reviewSchema.safeParse(bakery).success).toBe(true);
    expect(evidenceHolds(bakery)).toBe(true);
    const forged = structuredClone(bakery);
    forged.points.find((point) => point.topic === 'scope_size')!.quotes[0]!.text = '50 pages';
    expect(evidenceHolds(forged)).toBe(false);
  });
});

describe('contradictions', () => {
  const review = reviewRequest('I want a single page website for my salon. It should have 5 pages.', null);
  const sides = review.points.filter((point) => point.topic === 'scope_size');
  const linesAbout = (changes: Partial<BriefChanges>) => buildBrief(review, { ...NO_CHANGES, ...changes }).sections.flatMap((section) => section.lines).filter((line) => line.label === 'Page count');
  const isOpen = (changes: Partial<BriefChanges>) => openQuestions(review, { ...NO_CHANGES, ...changes }).some((question) => question.pointId === null);

  it('never calls either side Confirmed, and shows one line, not two', () => {
    expect(sides.map((point) => point.status)).toEqual(['unclear', 'unclear']);
    expect(sides[0]!.reason).toContain('5 pages');
    expect(review.questions.filter((question) => question.question.includes('5 pages'))).toHaveLength(1);
    expect(linesAbout({})).toMatchObject([{ source: 'open', value: 'To be confirmed. The message says both “5 pages” and “single page”.' }]);
  });
  it('is settled by an answer, by marking one side clear, or by leaving one side out', () => {
    expect(isOpen({})).toBe(true);
    const answered = { answers: { 'question-conflict-1': '5 pages' } };
    const markedClear = { corrections: { [sides[0]!.id]: 'confirmed' as const } };
    const leftOut = { corrections: { [sides[0]!.id]: 'removed' as const } };
    expect(linesAbout(answered)).toMatchObject([{ value: '5 pages', source: 'answer' }]);
    expect(linesAbout(markedClear)).toMatchObject([{ value: '“single page”', source: 'corrected' }]);
    expect(linesAbout(leftOut)).toMatchObject([{ value: '“5 pages”', source: 'corrected' }]);
    for (const changes of [answered, markedClear, leftOut]) expect(isOpen(changes)).toBe(false);
  });

  it('writes a title, not "Want an app for our members"', () => {
    const app = reviewRequest('We want an app for our members.', { model: 'test', result: { projectType: 'mobile_app', points: [{ topic: 'project_type', label: 'App', quote: 'want an app for our members', isVague: false, isExclusion: false, reason: '' }], questions: [], conflicts: [] } });
    expect(suggestedTitle(app)).toBe('App for our members');
  });
});
