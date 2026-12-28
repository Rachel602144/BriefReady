import type { ReviewQuestion } from '@/lib/review/types';
import type { Brief } from './buildBrief';

const lineText = (label: string, value: string) => (label ? `${label}: ${value}` : value);

export function briefAsText(brief: Brief, questions: ReviewQuestion[]): string {
  const parts = [brief.title, ''];
  for (const section of brief.sections) {
    parts.push(section.heading, ...section.lines.filter((line) => line.value.trim()).map((line) => `- ${lineText(line.label, line.value)}`), '');
  }
  if (brief.checklist.length > 0) parts.push('Deliverables checklist', ...brief.checklist.map((entry) => `[${entry.isTicked ? 'x' : ' '}] ${entry.text}`), '');
  if (questions.length > 0) parts.push('Questions still open', ...questions.map((question, position) => `${position + 1}. ${question.question}`), '');
  return parts.join('\n').trim();
}

/** Stops the client's own characters from turning into formatting. */
const escapeMarkdown = (text: string) => text.replace(/([\\`*_[\]<>#|])/g, '\\$1').replace(/\n+/g, ' ');

export function briefAsMarkdown(brief: Brief, questions: ReviewQuestion[]): string {
  const parts = [`# ${escapeMarkdown(brief.title)}`, ''];
  for (const section of brief.sections) {
    parts.push(`## ${section.heading}`, '', ...section.lines.filter((line) => line.value.trim())
      .map((line) => (line.label ? `- **${escapeMarkdown(line.label)}:** ${escapeMarkdown(line.value)}` : `- ${escapeMarkdown(line.value)}`)), '');
  }
  if (brief.checklist.length > 0) parts.push('## Deliverables checklist', '', ...brief.checklist.map((entry) => `- [${entry.isTicked ? 'x' : ' '}] ${escapeMarkdown(entry.text)}`), '');
  if (questions.length > 0) parts.push('## Questions still open', '', ...questions.map((question, position) => `${position + 1}. ${escapeMarkdown(question.question)}`), '');
  return `${parts.join('\n').trim()}\n`;
}

const CHOICE_LETTERS = ['a', 'b', 'c'];

export function questionAsText(question: ReviewQuestion): string {
  return [question.question, ...question.choices.map((choice, position) => `   ${CHOICE_LETTERS[position]}) ${choice}`)].join('\n');
}

/** One message the freelancer can send as it is. */
export function questionsAsMessage(questions: ReviewQuestion[]): string {
  if (questions.length === 0) return '';
  const intro = questions.length === 1
    ? 'Hi, thanks for your message. Before I give you a price and a date, I need to check one thing:'
    : `Hi, thanks for your message. Before I give you a price and a date, I need to check ${questions.length} things:`;
  const list = questions.map((question, position) => `${position + 1}. ${questionAsText(question)}`).join('\n\n');
  return `${intro}\n\n${list}\n\nYou can answer with the number and letter, like 1a, or in your own words.`;
}
