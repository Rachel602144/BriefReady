import { describe, expect, it } from 'vitest';
import { buildBrief, openQuestions, possibleProjects } from '@/lib/brief/buildBrief';
import { changesSchema, NO_CHANGES } from '@/lib/brief/changes';
import { answeredOnLink, clientSaysSchema, messageWithLink, newAnswers, newLinkSchema, questionsForClient, takeAnswer, withLink } from '@/lib/brief/clientLink';
import { reviewRequest } from '@/lib/review/reviewRequest';

const review = reviewRequest('I need a modern website for my bakery. 5 pages. Need it quickly.', null);
const link = { id: 'link', ownerKey: 'key' };
const launch = 'question-launch_date';

describe('the link a client answers on', () => {
  it('shows the client the questions, but never our notes about them', () => {
    const questions = questionsForClient(openQuestions(review, NO_CHANGES));
    expect(questions.length).toBeGreaterThan(4);
    expect(Object.keys(questions[0]!)).toEqual(['id', 'question', 'choices']);
    expect(newLinkSchema.safeParse({ request: review.request, questions }).success).toBe(true);
    expect(newLinkSchema.safeParse({ request: review.request, questions: [] }).success).toBe(false);
  });

  it('brings an answer into the brief and rules out projects, like an answer the freelancer typed in', () => {
    const changes = takeAnswer(withLink(NO_CHANGES, link, [launch]), launch, { text: 'In 2 to 3 weeks', at: '2026-12-31T00:00:00.000Z' });
    const line = buildBrief(review, changes).sections.flatMap((section) => section.lines).find((one) => one.id === 'launch_date');
    expect(line).toMatchObject({ value: 'In 2 to 3 weeks', source: 'answer', questionId: launch });
    expect(possibleProjects(review, changes).count).toBe(possibleProjects(review, NO_CHANGES).count / 3);
    expect(answeredOnLink(changes, launch)).toBe('2026-12-31T00:00:00.000Z');
  });

  it('hands over each answer once, oldest first, and again only when the client changes it', () => {
    const first = { text: 'Within 1 week', at: '2026-12-31T00:00:01.000Z' };
    const second = { text: 'Order online', at: '2026-12-31T00:00:02.000Z' };
    const answers = { 'question-main_job': second, [launch]: first };
    let changes = withLink(NO_CHANGES, link, [launch, 'question-main_job']);
    expect(newAnswers(changes, answers).map(([id]) => id)).toEqual([launch, 'question-main_job']);
    changes = takeAnswer(takeAnswer(changes, launch, first), 'question-main_job', second);
    expect(newAnswers(changes, answers)).toEqual([]);
    expect(newAnswers(changes, { ...answers, [launch]: { text: 'In about a month', at: '2026-12-31T00:00:03.000Z' } }).map(([id]) => id)).toEqual([launch]);
  });

  it('keeps what the freelancer changes later, and then no longer says the client tapped it', () => {
    const taken = takeAnswer(withLink(NO_CHANGES, link, [launch]), launch, { text: 'Within 1 week', at: '2026-12-31T00:00:01.000Z' });
    const changed = { ...taken, answers: { ...taken.answers, [launch]: 'In 10 days' } };
    expect(newAnswers(changed, taken.clientAnswers)).toEqual([]);
    expect(answeredOnLink(changed, launch)).toBeNull();
  });

  it('keeps the answers when the link is turned off, and asks again on a new link', () => {
    const taken = takeAnswer(withLink(NO_CHANGES, link, [launch]), launch, { text: 'Within 1 week', at: '2026-12-31T00:00:01.000Z' });
    expect(answeredOnLink({ ...taken, clientLink: null }, launch)).not.toBeNull();
    expect(withLink(taken, link, ['question-look']).clientAnswers).toHaveProperty(launch);
    expect(withLink(taken, link, [launch]).clientAnswers).toEqual({});
  });

  it('still reads briefs that were saved before there were links', () => {
    const { clientLink: _link, clientAnswers: _answers, ...older } = NO_CHANGES;
    expect(changesSchema.parse(older)).toEqual(NO_CHANGES);
  });

  it('refuses empty and far too long answers', () => {
    expect(clientSaysSchema.safeParse({ questionId: launch, text: '   ' }).success).toBe(false);
    expect(clientSaysSchema.safeParse({ questionId: launch, text: 'x'.repeat(501) }).success).toBe(false);
    expect(clientSaysSchema.safeParse({ questionId: launch, text: ' Friday ' }).data).toEqual({ questionId: launch, text: 'Friday' });
    expect(clientSaysSchema.safeParse({ hasOpened: true }).success).toBe(true);
  });

  it('writes a message that can be sent as it is', () => {
    expect(messageWithLink('https://site/c/abc', 7)).toBe('Hi, thanks for your message. Before I give you a price and a date, I need to check 7 things. You can tap the answers here, with no app and no account:\n\nhttps://site/c/abc');
    expect(messageWithLink('https://site/c/abc', 1)).toContain('I need to check one thing.');
  });
});
