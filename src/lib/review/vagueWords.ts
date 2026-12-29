import type { TopicId } from './types';

export interface VagueWord {
  /** Matches the word or phrase in a message. */
  pattern: RegExp;
  topic: TopicId;
  label: string;
  /** What goes wrong if the builder guesses. */
  consequence: string;
  question: (word: string) => string;
  choices: [string, string, string];
}

const LOOK_CONSEQUENCE = 'Two people can picture completely different designs, and the first draft gets rejected.';
const DATE_CONSEQUENCE = 'You may plan three weeks while the client expects three days.';

function look(pattern: RegExp, choices: [string, string, string], consequence = LOOK_CONSEQUENCE): VagueWord {
  return { pattern, topic: 'look', label: 'Look and style', consequence, question: (word) => `When you say “${word}”, which is closest?`, choices };
}

function date(pattern: RegExp): VagueWord {
  return {
    pattern, topic: 'launch_date', label: 'Launch date', consequence: DATE_CONSEQUENCE,
    question: (word) => `You wrote “${word}”. When do you need it live?`,
    choices: ['Within 1 week', 'In 2 to 3 weeks', 'In about a month'],
  };
}

/**
 * Words that sound like a requirement but cannot be built or checked as written.
 * A point that rests on one of these can never be Confirmed.
 */
export const VAGUE_WORDS: VagueWord[] = [
  look(/\bmodern(?:[- ]looking)?\b/i, ['Clean and minimal', 'Bold and colourful', 'Playful, with illustrations']),
  look(/\bsleek\b/i, ['Dark and dramatic', 'Light and minimal', 'Glossy, like a product page']),
  look(/\b(?:clean|minimal(?:istic|ist)?)\b/i, ['Mostly white space, few words', 'Simple, but with large photos', 'One colour and simple icons']),
  look(/\bprofessional(?:[- ]looking)?\b/i, ['Formal, like a bank', 'Friendly but tidy', 'Premium, like a luxury brand']),
  look(/\b(?:elegant|classy|premium|luxur(?:y|ious)|high[- ]end)\b/i, ['Dark with gold or serif details', 'Light with lots of space', 'Large photos and little text']),
  look(/\b(?:beautiful|attractive|stunning|good[- ]looking|nice(?:[- ]looking)?|pretty|cool|awesome|amazing|stylish|trendy|eye[- ]catching|ac(?:c|ch|h)ha(?! nahi)|acha(?! nahi)|good design|nice design|mast|badhiya)\b/i, ['Clean and minimal', 'Bold and colourful', 'Warm and personal']),
  look(/\b(?:make it pop|pops?(?= out)|wow factor|wow|jazzy|fancy)\b/i, ['Bright, strong colours', 'Large photos and big headlines', 'Movement and animation']),
  look(/\b(?:unique|creative|different from others|stand[- ]?out)\b/i, ['Unusual layout', 'Custom illustrations', 'A strong brand colour and tone']),
  look(/\b(?:simple(?: sa)?|basic|standard|normal|usual)\b/i, ['Few pages', 'Few features', 'A plain design'], '“Simple” can mean few pages, few features or a plain design, and each one changes the price.'),
  date(/\b(?:a\.s\.a\.p\.?|asap|as soon as possible|as early as possible|at the earliest)(?=\W|$)/i),
  {
    pattern: /\b(?:no (?:rush|hurry|deadline|fixed date)|(?:timeline|deadline|date|timing)s? (?:is|are) flexible|flexible (?:timeline|deadline|dates?)|whenever you can|take your time|jaldi nahi(?: hai)?)\b/i,
    topic: 'launch_date', label: 'Launch date',
    consequence: 'With no date at all, the work keeps slipping and the client may still have a day in mind.',
    question: (word) => `You wrote “${word}”. What is the latest day that still works for you?`,
    choices: ['Within a month', 'Within 3 months', 'There is no date, tell me yours'],
  },
  date(/\b(?:quick(?:ly)?|urgent(?:ly)?|immediately|right away|(?<!how )soon(?:est)?|in no time|short time|jaldi(?: se)?(?! nahi)|turant)\b/i),
  {
    pattern: /\bfast(?:er)?\b/i, topic: 'constraint', label: 'What “fast” means',
    consequence: '“Fast” can mean how soon you deliver or how quickly pages load. Those are two different jobs.',
    question: (word) => `By “${word}”, which do you mean?`,
    choices: ['Deliver it quickly', 'Pages must load quickly', 'Both'],
  },
  {
    pattern: /\b(?:user[- ]friendly|easy to use|intuitive|seamless|smooth)\b/i, topic: 'constraint', label: 'Ease of use',
    consequence: 'Nobody can check “easy to use” at delivery unless you agree on a task a real user must finish.',
    question: (word) => `How will we both know it is “${word}”?`,
    choices: ['A first-time visitor finishes the main task alone', 'It works well on a phone', 'It has as few steps as possible'],
  },
  {
    pattern: /\bscal(?:able|ability|e well)\b/i, topic: 'constraint', label: 'How much it must handle',
    consequence: 'Building for 100 users and for 100,000 users are very different prices.',
    question: () => 'How many people should it handle in the first year?',
    choices: ['Up to 1,000 a month', '1,000 to 10,000 a month', 'More than 10,000 a month'],
  },
  {
    pattern: /\b(?:secure|security|safe)\b/i, topic: 'constraint', label: 'What must be protected',
    consequence: 'Without naming what is protected, you can be blamed for a risk nobody mentioned.',
    question: () => 'What needs to be kept safe?',
    choices: ['Customer names and contact details', 'Payments', 'Only the admin area'],
  },
  {
    pattern: /\bresponsive\b/i, topic: 'constraint', label: 'Which screens it must fit',
    consequence: 'Testing on phones only and testing on every screen size take different amounts of time.',
    question: () => 'Which screens must it work well on?',
    choices: ['Phone and laptop', 'Phone, tablet and laptop', 'Mostly phone'],
  },
  {
    pattern: /\b(?:seo[- ]friendly|seo(?: optimi[sz]ed)?|rank(?:s|ing)? (?:high|on google|top)(?:er)?)\b/i, topic: 'constraint', label: 'Search ranking',
    consequence: 'You can prepare a site for search, but nobody can promise a position on Google.',
    question: () => 'What do you expect from search?',
    choices: ['Basic setup so Google can find it', 'Pages written for certain keywords', 'Ongoing work every month'],
  },
  {
    pattern: /\b(?:(?:low|small|tight|limited|reasonable|flexible|good|decent) (?:budget|price|cost)|budget[- ]friendly|budget is (?:low|small|tight|limited|flexible)|cheap(?:est)?|affordable|economical|cost[- ]effective|pocket[- ]friendly|value for money|sasta|kam budget|budget (?:thoda |bahut |kaafi )?kam|(?:price|cost|rate|budget)s? (?:should|must) be (?:low|reasonable|affordable|fair))\b/i,
    topic: 'budget', label: 'Budget',
    consequence: 'You can spend hours on a quote the client was never going to accept.',
    question: (word) => `You wrote “${word}”. What is the most you can spend?`,
    choices: ['Up to ₹10,000', '₹10,000 to ₹30,000', 'More than ₹30,000'],
  },
  {
    pattern: /(?:\betc\b\.?|\band so on\b|\band (?:other|more) (?:stuff|things|features)\b|\ball the (?:usual|basic|standard|necessary|required) (?:pages|features|things|stuff)\b|\bsome (?:features|pages|stuff|things|extra)\b|\ba few (?:pages|features|things)\b|\bwaghera\b|\bvagera\b)/i,
    topic: 'deliverable', label: 'Open-ended list',
    consequence: 'An open list has no end. The client can keep adding work and call it part of the deal.',
    question: (word) => `You wrote “${word}”. What exactly should be on the list?`,
    choices: ['Only what is named in the message', 'I will send the full list', 'Please suggest, and I will approve it'],
  },
  {
    pattern: /\b(?:high[- ]quality|top[- ]quality|best quality|world[- ]class|top[- ]notch|perfect)\b/i, topic: 'finished_when', label: 'What counts as finished',
    consequence: 'If “quality” is never described, the client decides at the end and you redo work for free.',
    question: (word) => `What would make you say it is “${word}” and approve it?`,
    choices: ['It matches an example I will send', 'It passes a list we agree on now', 'I approve each stage'],
  },
  {
    pattern: /\bunlimited (?:revisions|changes|edits)\b/i, topic: 'revisions', label: 'Rounds of changes',
    consequence: 'Unlimited changes means the job never ends.',
    question: () => 'How many rounds of changes should the price include?',
    choices: ['1 round', '2 rounds', '3 rounds'],
  },
];

export interface VagueMatch {
  word: VagueWord;
  start: number;
  end: number;
  text: string;
}

export function findVagueWords(text: string): VagueMatch[] {
  const matches: VagueMatch[] = [];
  for (const word of VAGUE_WORDS) {
    for (const match of text.matchAll(new RegExp(word.pattern.source, 'gi'))) {
      matches.push({ word, start: match.index, end: match.index + match[0].length, text: match[0] });
    }
  }
  // When two entries match the same words, keep the longer one.
  return matches
    .filter((match) => !matches.some((other) => other !== match && other.start <= match.start && other.end >= match.end && other.end - other.start > match.end - match.start))
    .sort((first, second) => first.start - second.start);
}
