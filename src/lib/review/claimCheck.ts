import type { QuoteSpan, TopicId } from './types';

/**
 * A real quote can still be used to prove something else: "Home delivery", with the quote "5 pages".
 * `quoteFitsTopic` refuses a quote that has nothing to do with its topic.
 * `honestLabel` drops a name that says more than the quote does, and uses the client's own words.
 */

const TIME = /\b(?:hours?|days?|weeks?|months?|years?|din|haft[ae]|mahin[ae]|saal|tomorrow|tonight|today|kal|aaj|weekend|(?:mon|tues|wednes|thurs|fri|satur|sun)day|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|christmas|diwali|eid|holi|new year)\b|\d{1,2}[/.-]\d{1,2}/i;
const MONEY = /[₹$€£]|\b(?:rs|inr|usd|eur|gbp|rupees?|dollars?|euros?|pounds?|lakhs?|lacs?|crores?|haza+r|thousand|budget|paise|spend|price|cost)\b|\d\s?k\b/i;
const SHORT_TIME = /\b(?:sec(?:ond)?s?|min(?:ute)?s?|hours?|hrs?)\b/i;
const BARE_COUNT = /^\W*\d[\d,]*\s+[a-z]+\W*$/i;
const HAS_DIGIT = /\d/;
/** "2 per week" is how often, not when. */
const HOW_OFTEN = /\d\s*(?:[a-z]+\s+){0,2}(?:per|every|each|a|\/)\s*(?:day|week|month|year)\b|\b(?:daily|weekly|monthly|(?:every|each) (?:hour|day|night|morning|evening|week|month|(?:mon|tues|wednes|thurs|fri|satur|sun)day))\b/i;
/** Words that say how the client will judge the work, not when it is due. */
const A_CHECK = /accept|approv|criteria|\b(?:after|once|when|tests?|tested|pass(?:es)?|match(?:es)?|works?|working)\b/i;
/** "5 pages" is an amount of work. "4 rooms" is a hotel. */
export const WORK_UNIT = /\b(?:pager|(?:page|screen|section|product|item|sku|post|article|blog|word|video|clip|reel|design|option|concept|logo|flyer|poster|banner|photo|image|picture|slide|form|template|email|newsletter|level|module|feature|report|invoice|record|row|episode|size|version|variant|drawing|illustration|chart|sheet|chapter|lesson|question|song|track|card|label|icon|campaign|ad|landing page|keyword)s?)\b/i;

/** The places a design ends up in. They decide which files the client needs. */
const PLACE = /\b(?:instagram|facebook|whats ?app|linkedin|youtube|social media|web ?site|(?:shop|store) ?(?:sign|front|board)s?|sign ?boards?|signage|packag(?:ing|es?)|labels?|boxes|cups?|bags?|t-?shirts?|uniforms?|menus?|(?:visiting|business) cards?|letterheads?|banners?|hoardings?|flyers?|posters?|stickers?)\b/i;
const IS_USED = /\b(?:us(?:e[ds]?|ing)|put|print(?:ed)?|show[ns]?|goes|for)\b/i;
const IS_OWNED = /\b(?:rights?|licen[cs]es?|own(?:s|ed|ership)?|copyright|exclusive(?:ly)?)\b/i;
/** "Use it on the shop sign" says where a design is used. It does not say who owns it. */
export const saysWhereItIsUsed = (words: string) => namesAPlace(words) && IS_USED.test(words);
/** For a topic that is about places anyway, the place alone is enough. */
export const namesAPlace = (words: string) => PLACE.test(words) && !IS_OWNED.test(words);

const CUES: Partial<Record<TopicId, { about: string; words: RegExp }>> = {
  audience: { about: 'who it is for', words: /customer|client|user|people|student|parent|member|teacher|patient|visitor|reader|viewer|audience|buyer|guest|donor|farmer|employee|staff|team|compan|business|owner|adult|teen|child|kids?|famil|women|men\b|girl|boy|senior|tourist|couple|age[ds]?\b|professionals|freelancer|\bfor (?:the )?[a-z]+s\b/i },
  file_formats: { about: 'file formats', words: /\b(?:png|jpe?g|svg|pdf|ai|psd|eps|mp4|mov|gif|webp|figma|docx?|pptx?|xlsx?|excel|csv|formats?|files?|vector|print|editable)\b/i },
  accounts: { about: 'who logs in', words: /log ?in|log on|account|sign ?-?(?:up|in)|user|member|register|password|admin|profile|student|staff|otp/i },
  payments: { about: 'payments', words: /pay|razorpay|stripe|upi|card|cash|\bcod\b|gateway|checkout|subscription|donat|paisa|paise|fees?/i },
  delivery: { about: 'delivery', words: /deliver|ship|courier|pick ?-?up|dispatch|parcel/i },
  languages: { about: 'languages', words: /language|lingual|translat|english|hindi|tamil|marathi|bengali|telugu|gujarati|kannada|malayalam|odia|assamese|punjabi|urdu|french|spanish|german|italian|portuguese|russian|chinese|japanese|korean|arabic/i },
  platforms: { about: 'where it must run', words: /android|\bios\b|iphone|ipad|mobile|phone|tablet|desktop|laptop|computer|windows|\bmac\b|browser|\bweb\b|instagram|facebook|linkedin|youtube|twitter|whatsapp|telegram|tiktok/i },
  finished_when: { about: 'when the work is finished', words: /done|finish|complet|accept|approv|ready|criteria|after|once|when|test|pass|match|work(?:s|ing)/i },
  revisions: { about: 'rounds of changes', words: /revision|change|edit|round|redo|iteration|correction/i },
  usage_rights: { about: 'who may use the work', words: /right|licen[cs]|own|copyright|commercial|exclusive/i },
  data_source: { about: 'where the data comes from', words: /data|excel|sheet|csv|tally|\berp\b|\bcrm\b|\bapi\b|files?|email|form|register|rss|feed|records?|stripe/i },
  hosting: { about: 'the domain or hosting', words: /host|domain|server|cloud|\burl\b|\baws\b|godaddy|vercel|\.com|\.in\b/i },
  content_owner: { about: 'photos, text or other material', words: /photo|picture|image|\bpics?\b|text|content|copy|logo|video|audio|recording|footage|script|caption|material|music|voice|details|descriptions?|write|files?/i },
  approver: { about: 'who approves the work', words: /approv|sign(?:s|ed)? off|decid|decision|final (?:say|call|ok)|go ahead/i },
  maintenance: { about: 'help after launch', words: /support|maint|updat|after|later|month|year|fix|service/i },
};

/** Returns why a quote cannot prove a point on this topic, or null when it can. */
export function quoteOffTopic(topic: TopicId, quote: string, clause: string): string | null {
  const nothingAbout = (about: string) => `The words are real, but they say nothing about ${about}.`;
  switch (topic) {
    case 'launch_date': return HAS_DIGIT.test(quote) && !TIME.test(quote) || HOW_OFTEN.test(quote) ? nothingAbout('a date') : null;
    case 'budget': {
      const isPlainAmount = /\d{3,}|\d,\d/.test(quote) && MONEY.test(clause);
      return HAS_DIGIT.test(quote) && !MONEY.test(quote) && !isPlainAmount ? nothingAbout('the budget') : null;
    }
    // "10 to 15" on its own is fine when the pages come right after it.
    case 'scope_size': return !WORK_UNIT.test(/[a-z]{4,}/i.test(quote) ? quote : clause) || HAS_DIGIT.test(quote) && (MONEY.test(quote) || (TIME.test(quote) && !/\b(?:per|a|every|each)\b/i.test(quote))) ? nothingAbout('the amount of work') : null;
    case 'finished_when': return (TIME.test(quote) && !A_CHECK.test(quote)) || !CUES.finished_when!.words.test(clause) ? nothingAbout(CUES.finished_when!.about) : null;
    // "Employees apply, managers approve" is how their app works. It does not say who signs off your work.
    case 'approver': return !CUES.approver!.words.test(clause) || (/\bapproves?\W*$/i.test(quote) && !/\b(?:i|we|my|our|me|us)\b/i.test(quote) && !/^\s*(?:it|this|the|each|every|final)\b/i.test(clause.slice(clause.indexOf(quote) + quote.length))) ? nothingAbout(CUES.approver!.about) : null;
    case 'duration': return HAS_DIGIT.test(quote) && !SHORT_TIME.test(quote) ? nothingAbout('a length in time') : null;
    case 'file_formats': return CUES.file_formats!.words.test(clause) || saysWhereItIsUsed(quote) ? null : nothingAbout(CUES.file_formats!.about);
    case 'look': return BARE_COUNT.test(quote) || MONEY.test(quote) ? nothingAbout('the look') : null;
    default: {
      const cue = CUES[topic];
      // An audience has to be named in the quote itself. Nearly every message mentions customers somewhere.
      return cue && !cue.words.test(topic === 'audience' ? quote : clause) ? nothingAbout(cue.about) : null;
    }
  }
}

/** Words that name a kind of thing and add no promise of their own. */
const NEUTRAL = new Set(['the', 'and', 'for', 'with', 'not', 'wanted', 'online', 'feature', 'features', 'page', 'pages', 'option', 'system', 'support', 'section', 'user', 'users', 'customer', 'customers', 'client', 'clients', 'type', 'project', 'integration', 'function', 'website', 'site', 'app', 'required', 'requirement', 'must', 'have', 'need', 'needs', 'only', 'can', 'from', 'date']);
/** Different words for the same thing, so an honest name such as "Booking" for "appointments" is kept. */
const SAME_THING = [
  ['photo', 'pictur', 'image', 'galler'], ['order', 'buy', 'purchas', 'cart', 'checkout', 'shop'], ['login', 'log', 'sign', 'account'],
  ['book', 'reserv', 'appointment', 'slot'], ['pay', 'payment', 'upi', 'razorpay', 'stripe', 'card'], ['map', 'location', 'direction'],
  ['notif', 'alert', 'remind'], ['offline', 'internet'], ['chat', 'messag'], ['review', 'testimonial', 'rating'], ['colour', 'color', 'black', 'white', 'green', 'gold', 'blue', 'red', 'pink'],
];

const stem = (word: string) => word.toLowerCase().replace(/(?:ings?|ed|es|s)$/, '');
function meansTheSame(first: string, second: string): boolean {
  const [a, b] = [stem(first), stem(second)];
  if (a === b) return true;
  const shared = Math.min(a.length, b.length);
  // "cake" and "cakes", "order" and "ordering"
  if (shared >= 3 && a.slice(0, Math.min(5, shared)) === b.slice(0, Math.min(5, shared)) && (shared >= 4 || Math.abs(a.length - b.length) <= 1)) return true;
  return SAME_THING.some((group) => group.some((word) => a.startsWith(word)) && group.some((word) => b.startsWith(word)));
}
const wordsOf = (text: string) => text.match(/[\p{L}]{3,}/gu) ?? [];

const LONGEST_LABEL = 60;
const NEGATION_LEAD = /^.*?\b(?:don['’]?t|do not|no need (?:for|of)|no|not|without|never|avoid)\b\s*(?:want|need|use|add|include)?\s*/i;

/** Keeps a label only if every word that carries meaning is backed by the quote. */
export function honestLabel(label: string, quote: QuoteSpan, isExclusion: boolean): string {
  const claimed = wordsOf(label.replace(/^not wanted:\s*/i, '')).filter((word) => !NEUTRAL.has(word.toLowerCase()));
  const proven = wordsOf(quote.text);
  const isBacked = claimed.length > 0 && claimed.every((word) => proven.some((other) => meansTheSame(word, other)));
  if (isBacked) return label;
  const own = (isExclusion ? quote.text.replace(NEGATION_LEAD, '') : quote.text).trim() || quote.text.trim();
  const short = own.length > LONGEST_LABEL ? `${own.slice(0, LONGEST_LABEL - 1).trimEnd()}…` : own;
  return isExclusion ? `Not wanted: ${short}` : short.charAt(0).toUpperCase() + short.slice(1);
}
