import { z } from 'zod';
import { MAX_REQUEST_LENGTH } from '@/lib/review/limits';
import type { ReviewQuestion } from '@/lib/review/types';
import type { BriefChanges } from './changes';

/** The client sees the question and its likely answers. Why it matters is a note for the freelancer, so it never leaves their page. */
const clientQuestion = z.object({ id: z.string().min(1).max(80), question: z.string().min(1).max(1000), choices: z.array(z.string().min(1).max(500)).max(3) });
export type ClientQuestion = z.infer<typeof clientQuestion>;

export const newLinkSchema = z.object({ request: z.string().min(1).max(MAX_REQUEST_LENGTH), questions: z.array(clientQuestion).min(1).max(150) });
/** What the client's page may send: "I opened it", or one answer. */
export const clientSaysSchema = z.union([
  z.object({ hasOpened: z.literal(true) }),
  z.object({ questionId: z.string().min(1).max(80), text: z.string().trim().min(1).max(500) }),
]);

export interface ClientAnswer {
  text: string;
  /** When it reached our server, as an ISO date. */
  at: string;
}
export type ClientAnswers = Record<string, ClientAnswer>;

export const questionsForClient = (questions: ReviewQuestion[]): ClientQuestion[] => questions.map(({ id, question, choices }) => ({ id, question, choices }));

/** The answers that arrived since the last look, oldest first. */
export function newAnswers(changes: BriefChanges, answers: ClientAnswers): [questionId: string, answer: ClientAnswer][] {
  return Object.entries(answers).filter(([id, answer]) => changes.clientAnswers[id]?.at !== answer.at).sort(([, first], [, second]) => first.at.localeCompare(second.at));
}

/** Puts one answer from the client into the brief. A later change by the freelancer stays, until the client answers that question again. */
export function takeAnswer(changes: BriefChanges, questionId: string, answer: ClientAnswer): BriefChanges {
  return { ...changes, answers: { ...changes.answers, [questionId]: answer.text }, clientAnswers: { ...changes.clientAnswers, [questionId]: answer } };
}

/** When the client gave this answer on the link. Null if the freelancer entered it, or has changed it since. */
export function answeredOnLink(changes: BriefChanges, questionId: string): string | null {
  const answer = changes.clientAnswers[questionId];
  return answer && changes.answers[questionId] === answer.text ? answer.at : null;
}

/** Puts a fresh link into the changes. Questions that are asked again count as open until the client answers them on this link. */
export function withLink(changes: BriefChanges, link: { id: string; ownerKey: string }, asked: string[]): BriefChanges {
  return { ...changes, clientLink: { id: link.id, ownerKey: link.ownerKey, asked }, clientAnswers: Object.fromEntries(Object.entries(changes.clientAnswers).filter(([id]) => !asked.includes(id))) };
}

export const messageWithLink = (link: string, count: number) => `Hi, thanks for your message. Before I give you a price and a date, I need to check ${count === 1 ? 'one thing' : `${count} things`}. You can tap the answers here, with no app and no account:\n\n${link}`;
