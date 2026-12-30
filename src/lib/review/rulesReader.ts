import { saysWhereItIsUsed } from './claimCheck';
import { clauseAround, isNegated, spanAt } from './quotes';
import type { ProjectType, ReaderResult, SuggestedPoint, TopicId } from './types';
import { findVagueWords } from './vagueWords';

/**
 * Reads a message with fixed rules and no AI. It has two jobs:
 *  1. keep BriefReady working when the AI is busy, offline or not set up,
 *  2. catch plain facts and vague words that the AI skipped.
 * Its suggestions go through the same evidence check as the AI's.
 */

const NUMBER = '(?:\\d{1,3}(?:,\\d{2,3})*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)';
const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DAY_NAME = '(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)';
const LANGUAGE = '(?:english|hindi|tamil|marathi|bengali|telugu|gujarati|kannada|malayalam|odia|assamese|punjabi|urdu|french|spanish|german|italian|portuguese|russian|chinese|japanese|korean|arabic)';
const COLOUR = '(?:(?:bright|dark|light|deep|pastel) )?(?:black|white|red|blue|navy|green|yellow|orange|purple|pink|brown|gold|silver|grey|gray|beige|cream|maroon|teal|turquoise)';
const TAIL = '(?=[.,;:!?\\n)]|$|\\s+(?:with|without|that|which|and|where|so|to|in|by|asap|using|having|on|but|like|quickly|urgently)\\b)';

const PROJECT_TYPE_PATTERNS: [ProjectType, RegExp][] = [
  ['online_store', new RegExp(`\\b(?:e-?commerce(?: (?:web ?site|store|site|app))?|online (?:[a-z]+ ){0,2}(?:store|shop)|shopify (?:store|site|web ?site)|web ?store)(?: for (?:my|our|a|an|the)(?: [\\w'’-]+){1,4}?${TAIL})?`, 'gi')],
  ['mobile_app', new RegExp(`\\b(?:(?:mobile|android|ios|iphone|phone|flutter|delivery|fitness|booking) app(?:lication)?|app(?! store))(?: for (?:my|our|a|an|the)(?: [\\w'’-]+){1,4}?${TAIL})?\\b`, 'gi')],
  ['web_app', new RegExp(`\\b(?:web ?app(?:lication)?|(?:web )?portal|saas(?: (?:product|platform|tool))?|crm|erp|(?:[a-z]+ )?management system|booking system|(?:custom )?software|platform|(?<!excel |bi )dashboard)(?: for (?:my|our|a|an|the)(?: [\\w'’-]+){1,4}?${TAIL})?`, 'gi')],
  ['website', new RegExp(`\\b(?:web ?sites?|(?<=\\b(?:make|makes|build|builds|create|design|need|want|new) (?:(?:me|us|a|an|the|my|our|new) ){0,2})sites?|web ?page|landing page|portfolio(?: site)?|wordpress site)(?: for (?:my|our|a|an|the)(?: [\\w'’-]+){1,4}?${TAIL})?`, 'gi')],
  ['design', new RegExp(`\\b(?:logo|brochure|flyer|poster|business card|banner|packaging|brand(?:ing| identity)|menu design|invitation|ui design|figma design)s?(?: for (?:my|our|a|an|the)(?: [\\w'’-]+){1,4}?${TAIL})?`, 'gi')],
  ['video', new RegExp(`\\b(?:(?:promo|explainer|product|wedding|youtube|promotional) )?(?:video|reel|animation|clip|podcast)s?\\b(?! (?:a|per|every|each) (?:week|month))(?: edit(?:ing|or)?)?(?: for (?:my|our|a|an|the)(?: [\\w'’-]+){1,4}?${TAIL})?`, 'gi')],
  ['marketing', /\b(?:social media(?: (?:marketing|management|posts?|handling))?|digital marketing|instagram (?:posts?|page|marketing|management)|content (?:writing|calendar)|ad campaign|google ads|facebook ads|blog posts?|articles?|newsletters?)\b/gi],
  ['automation', /\b(?:automat(?:ion|e)(?: script)?|scrap(?:e|er|ing)|python script|script|excel (?:sheet|macro|dashboard)|power ?bi dashboard|data (?:entry|analysis|cleaning)|chat ?bot|bot)\b/gi],
];

const OTHER_WORK = /\b(?:web ?sites?|sites?|apps?|software|systems?|bots?|designs?|logos?|videos?|photo ?shoots?|content|articles?|translations?|course|presentation|slides|report|research|model|games?|plugin|extension|api|tool|pages?|illustrations?|animations?|music|audio|voice ?over|campaign|seo|script|spreadsheet|template|sheet|prototype|theme|widget|catalogue|dashboard|portal|platform)\b/i;
/** "pet grooming place" is the client's business. "website for my bakery" is something to build. */
export const namesSomethingToBuild = (text: string) => OTHER_WORK.test(text) || PROJECT_TYPE_PATTERNS.some(([, pattern]) => new RegExp(pattern.source, 'i').test(text));

const CHANNELS_LABEL = 'Channels';
export const COLOURS_LABEL = 'Colours';

const FEATURE_PATTERNS: [TopicId, string, RegExp][] = [
  ['payments', 'Online payment', /\b(?:online payments?|payment gateway|pay online|razorpay|stripe|paypal|upi|card payments?|cash on delivery|cod)\b/gi],
  ['delivery', 'Delivery', /\b(?:home delivery|free delivery|free shipping|courier|ship(?:ping)? (?:all over|across|to) [a-z]+(?: [a-z]+)?|customers? (?:can )?pick ?up|self[- ]pickup|deliver(?:y)? (?:across|all over|within|in) [a-z]+(?: [a-z]+)?)\b/gi],
  ['feature', 'Online ordering', /\b(?:order(?:s|ing)?(?: \w+){0,2} online|online order(?:s|ing)?|take orders|place orders|add to cart|shopping cart|checkout)\b/gi],
  ['feature', 'Booking', /\b(?:online (?:booking|reservation)s?|book(?:ing)? (?:a |an |their |our )?(?:tables?|appointments?|slots?|class(?:es)?|rooms?|rides?|services?|trainers?|tickets?|courts?|demos?)|appointment booking|table booking|appointments?|reservations?)\b/gi],
  ['feature', 'Contact form', /\b(?:contact|enquiry|inquiry|feedback|quote) form\b/gi],
  ['feature', 'Photo gallery', /\b(?:photo |image |picture )?gallery\b/gi],
  ['feature', 'Menu', /\b(?:our |the |digital |online |qr )?menu\b(?! design)/gi],
  ['feature', 'Blog', /\bblog(?! posts?)(?: section| page)?\b/gi],
  ['feature', 'Search', /\bsearch (?:bar|function|option|feature|box)\b/gi],
  ['feature', 'Admin panel', /\badmin (?:panel|dashboard|page|login|area)\b/gi],
  ['feature', 'Live chat', /\b(?:live chat|chat support|chat feature)\b/gi],
  // "Send it to me on WhatsApp" is not a feature. A button, orders or reminders on WhatsApp are.
  ['integrations', 'WhatsApp', /\b(?:whats ?app (?:button|chat|integration|link|orders?|notifications?|reminders?|alerts?|bot)|(?:orders?|bookings?|enquir(?:y|ies)|connect(?:ed)?|link(?:ed)?|integrat(?:e|ed|ion)|alerts?|reminders?|updates?)(?: \w+){0,2} (?:on|to|via|through|with|over|by) whats ?app)\b/gi],
  ['constraint', COLOURS_LABEL, new RegExp(`\\b(?:${COLOUR}(?:(?:,|,? and| &) ?${COLOUR})+(?: only| colou?rs?| theme)?|${COLOUR} (?:colou?rs?|theme|background))\\b`, 'gi')],
  ['feature', 'Map or directions', /\b(?:google maps?|location map|maps?|directions)\b/gi],
  ['feature', 'Notifications', /\b(?:push |email |sms )?notifications?\b/gi],
  ['feature', 'Reviews or testimonials', /\b(?:customer |client )?(?:reviews|testimonials|ratings)\b/gi],
  ['feature', 'Newsletter sign-up', /\bnewsletter(?: sign ?-?up)?\b/gi],
  ['feature', 'Order tracking', /\b(?:order|delivery|live|gps|real[- ]time) tracking\b/gi],
  ['feature', 'Reports', /\b(?:(?:daily|weekly|monthly|sales) )?reports?\b/gi],
  ['feature', 'Dark mode', /\bdark mode\b/gi],
  ['feature', 'Works offline', /\b(?:works? (?:offline|without (?:the |an? )?(?:internet|network|wi-?fi)(?: connection)?)|offline (?:mode|access|use))\b/gi],
  ['accounts', 'User accounts', /\b(?:user (?:accounts?|login|registration)|customer (?:accounts?|login)|log ?in(?: page| system)?|sign ?-?up(?: page)?|sign ?-?in)\b/gi],
  ['languages', 'Languages', new RegExp(`\\b(?:in (?:both )?${LANGUAGE}(?:(?:,| and| or| &) ?${LANGUAGE})*(?: only)?|multi-?lingual|multiple languages)\\b`, 'gi')],
  ['platforms', 'Platforms', /\b(?:(?:both )?android (?:and|&) (?:ios|iphone)|(?:both )?(?:ios|iphone) (?:and|&) android|android only|only android|ios only|only iphone|for android|for ios|for iphone|(?:android|ios|iphone)(?= app))\b/gi],
  ['platforms', CHANNELS_LABEL, /\b(?:on (?:instagram|facebook|linkedin|youtube|twitter|x)(?:(?:,| and| &) ?(?:instagram|facebook|linkedin|youtube|twitter|x))*)\b/gi],
  ['data_source', 'Where the data comes from', /\b(?<!(?:put|save|store|write|export|add)(?: (?:it|them|this|that|everything|data))? )(?:(?:from|in|using) (?:our |my |an? |the )?(?:excel|google sheets?|csv|spreadsheets?|database|tally|erp|crm)(?: (?:files?|sheets?|system))?)\b/gi],
  ['hosting', 'Domain and hosting', /\b(?:(?:i|we) (?:already )?(?:have|own|bought|got)(?: \w+){0,3} (?:domain|hosting)(?: and hosting)?|(?:domain|hosting)(?: and (?:domain|hosting))? (?:is|are) (?:ready|already \w+))\b/gi],
  ['file_formats', 'File formats', /\b(?:in )?(?:png|jpe?g|svg|pdf|ai (?=files?|format)|psd|eps|mp4)(?:(?:,| and| or| &) ?(?:png|jpe?g|svg|pdf|ai|psd|eps|mp4))*(?: (?:format|files?))?\b/gi],
  ['revisions', 'Rounds of changes', new RegExp(`\\b${NUMBER} (?:rounds? of )?(?:revisions?|changes|edits)\\b`, 'gi')],
  ['maintenance', 'Help after launch', new RegExp(`\\b${NUMBER} (?:months?|years?|weeks?) (?:of )?(?:free )?(?:support|maintenance)\\b`, 'gi')],
];

const CONTENT_OWNER_PATTERNS = [
  /\b(?:i|we)(?:'ll|’ll| will| can| shall)? (?:send|provide|give|share|supply|upload|have)(?:[^.\n;!?]{0,40}?)\b(?:photos?|pictures|images|text|content|copy|logo|videos?|footage|audio|recordings?|script|descriptions?)(?: and (?:the )?(?:photos?|pictures|images|text|content|copy|logo|videos?|footage|audio|recordings?|script|descriptions?))*/gi,
  /\b(?:you|designer|developer|freelancer) (?:must|should|will|need to|have to|can)?\s?(?:write|provide|create|arrange|find|make)(?:[^.\n;!?]{0,30}?)\b(?:photos?|pictures|images|text|content|copy|captions?|footage|audio|recordings?|script|descriptions?)/gi,
  /\b(?:photos?|pictures|images|text|content|copy|footage|audio|recordings?|script)(?: and (?:photos?|pictures|images|text|content|copy|script))? (?:is|are|will be) (?:ready|provided|sent|shared|available)(?: by (?:us|me|you))?/gi,
];

const DATE_PATTERNS = [
  new RegExp(`\\b(?:(?:by|before|on|until|till|due|deadline(?: is)?:?|launch(?: on)?|no later than) )?(?:\\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MONTH}|${MONTH} \\d{1,2}(?:st|nd|rd|th)?)(?:,? \\d{4})?\\b`, 'gi'),
  new RegExp(`\\b(?:(?:by|before|on|until|till|due) (?:next |this |coming )?|this (?:coming )?)${DAY_NAME}\\b`, 'gi'),
  new RegExp(`\\b(?:in|within|under|inside) (?:the next )?${NUMBER}(?: ?(?:-|to) ?${NUMBER})? (?:hours?|days?|weeks?|months?)\\b`, 'gi'),
  new RegExp(`\\b${NUMBER} (?:din|hafte|mahine) (?:me|mein|ke andar)\\b`, 'gi'),
  new RegExp(`\\b(?:by|before) (?:tomorrow|tonight|(?:the )?end of (?:the |this |next )?(?:week|month|year|${MONTH}))\\b`, 'gi'),
  /\bkal tak\b/gi,
];

const LOOSE_DATE_PATTERNS: [RegExp, string][] = [
  [/\b(?:next (?:week|month|year)|this month|in a (?:few|couple of) (?:days|weeks|months)|sometime (?:next|this) (?:week|month))\b/gi, 'This gives a rough time, not a day you can plan for.'],
  [/\bbefore (?:we|i|(?:my|our|the) \w+) (?:open|launch|start)s?\b/gi, 'Only the client knows which day that is.'],
  [/\b(?:by |before |on )?\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, 'This date can be read as day/month or month/day.'],
];

const COUNT_PATTERNS = [
  new RegExp(`\\b${NUMBER}(?: ?(?:-|to|or) ?${NUMBER})?[- ]?(?:(?:instagram|facebook|linkedin|social media|product|blog|different|unique|short|web) )?(?:pages?|pager|screens?|posts?|products?|designs?|videos?|clips?|reels?|options?|concepts?|articles?|flyers?|posters?|banners?|logos?)(?: (?:a|per|every|each) (?:week|month|day))?\\b`, 'gi'),
  /\b(?:single[- ]page|one[- ]pager?)\b/gi,
];
/** In design work "a few options" is the size of the job, and nobody knows how many that is. */
const LOOSE_COUNT = '\\b(?:a (?:few|couple of)|few|some|several|multiple|many|different) (?:(?:different|nice|good|design|logo|unique) )*(?:options?|designs?|concepts?|versions?|variations?|samples?|drafts?)\\b';
export const isLooseCount = (words: string) => new RegExp(LOOSE_COUNT, 'i').test(words);
const WHERE_USED_PATTERN = /\b(?:us(?:e[ds]?|ing)|put|print(?:ed)?|show[ns]?) (?:(?:it|them|this|that|the \w+) )?(?:on|in|for|at|as) [^.;!?\n]{2,90}?(?=[.;!?\n]|$|,? (?:and |but )?(?:i|we|it|no|please|(?:my |our )?budget)\b)/gi;
const APPROXIMATE = /\b(?:about|around|approx(?:imately)?|roughly|maybe|some|nearly|at least|up ?to|minimum|kam se kam|lagbhag)\s+$/i;

const DURATION_PATTERN = new RegExp(`\\b${NUMBER}(?: ?(?:-|to) ?${NUMBER})?[- ]?(?:seconds?|secs?|minutes?|mins?)(?: long)?\\b`, 'gi');

const MONEY = '(?:(?:₹|rs\\.?|inr|\\$|usd|€|eur|£|gbp)\\s?\\d[\\d,]*(?:\\.\\d+)?\\s?(?:k|lakhs?|lacs?|crores?|haza+r|thousand)?\\b|(?<![\\d.,])\\b\\d[\\d,]*(?:\\.\\d+)?\\s?(?:k|lakhs?|lacs?|crores?|haza+r|thousand)?\\s?(?:rs\\b|rupees|inr\\b|usd\\b|eur\\b|gbp\\b|dollars|euros|pounds)|\\bbudget(?: is| of|:| can (?:be|go(?: up)?))?(?: around| about| roughly| approx| max| maximum| up to| to| under)?\\s?\\d[\\d,]*\\s?(?:k|lakhs?|lacs?|crores?|haza+r|thousand)?\\b(?:\\s?(?:rs\\b|rupees|inr\\b|usd\\b|eur\\b|gbp\\b|dollars|euros|pounds))?)';
const BUDGET_PATTERN = new RegExp(`${MONEY}(?:\\s?(?:-|to)\\s?${MONEY})?`, 'gi');

const FINISHED_PATTERN = /\b(?:(?:done|finished|complete|ready|accepted) (?:when|once|only (?:when|if|after))|acceptance criteria|(?:final )?payment (?:after|once|when|on))[^.\n;!?]{3,90}/gi;
const APPROVER_PATTERN = /\b(?:(?:my|our) (?:boss|manager|partner|team|board|committee|principal|ceo|head|wife|husband|founder|director|client)|i) (?:will|must|has to|have to|needs? to) (?:approve|sign off|give (?:the )?(?:final )?approval)[^.\n;!?]{0,40}/gi;
const EXCLUSION_PATTERN = /\b(?:(?:i|we) (?:really )?(?:don['’]?t|do not) (?:want|need|like)|(?:please )?(?:don['’]?t|do not|never) (?:use|add|include|put)|no need (?:for|of)|(?:please )?(?:avoid|without)|no)(?: any| a| an| the)? (?!internet|network|wi-?fi|problem|rush|later|more|less|issue|idea|one\b|worries|matter)[a-z][^.,;!?\n]{2,60}?(?=[.,;!?\n]|$| but | because | and (?:i|we) )/gi;
const EXCLUSION_LEAD = /^(?:(?:i|we) (?:really )?(?:don['’]?t|do not) (?:want|need|like)|(?:please )?(?:don['’]?t|do not|never) (?:use|add|include|put)|no need (?:for|of)|(?:please )?(?:avoid|without)|no)\s+(?:any |a |an |the )?/i;
const REFERENCE_PATTERN = /(?:\bhttps?:\/\/[^\s)]+|\bwww\.[^\s)]+|\b(?:similar to|same as|inspired by|just like|like) (?:the )?(?:[A-Z][\w.&'’-]+)(?: [A-Z][\w.&'’-]+){0,2}(?: (?:ads?|web ?site|site|app|store|logo|videos?|page))?)/g;
const COMPETITOR_PATTERN = /\b(?:similar to|same as|just like|like) (?:our|my|the|other|a) (?:main )?(?:competitors?|old (?:web ?site|site|one|logo)|previous (?:web ?site|site|one|logo))\b/gi;
const MOOD_FEATURES = /\bcustomers? (?:can|should|must|could) [^.\n;!?]{4,70}?(?=[.,;!?\n]|$| and (?:i|we|they|customers?) )/gi;

function suggestion(topic: TopicId, label: string, quote: string, overrides: Partial<SuggestedPoint> = {}): SuggestedPoint {
  return { topic, label, quote: quote.trim(), isVague: false, isExclusion: false, reason: '', ...overrides };
}

function detectProjectType(message: string): { projectType: ProjectType; quote: string | null } {
  let best: { projectType: ProjectType; quote: string; index: number; rank: number } | null = null;
  PROJECT_TYPE_PATTERNS.forEach(([projectType, pattern], rank) => {
    for (const match of message.matchAll(pattern)) {
      const span = spanAt(message, match.index, match.index + match[0].trimEnd().length);
      if (isNegated(message, span)) continue;
      const candidate = { projectType, quote: span.text, index: match.index, rank };
      // The first thing a client names is usually what they are buying. Ties go to the more specific type.
      const isBetter = !best || candidate.index < best.index - 25 || (Math.abs(candidate.index - best.index) <= 25 && rank < best.rank);
      if (isBetter) best = candidate;
      break;
    }
  });
  const found = best as { projectType: ProjectType; quote: string } | null;
  return found ? { projectType: found.projectType, quote: found.quote } : { projectType: 'other', quote: null };
}

/** `knownType` is the type the AI saw. Some rules only make sense for one type, such as the length of a video. */
export function readWithRules(message: string, knownType?: ProjectType): ReaderResult {
  const points: SuggestedPoint[] = [];
  const { projectType: seenType, quote: projectTypeQuote } = detectProjectType(message);
  const projectType = knownType ?? seenType;
  if (projectTypeQuote && projectType === seenType) points.push(suggestion('project_type', 'Type of project', projectTypeQuote));

  for (const match of message.matchAll(EXCLUSION_PATTERN)) {
    const clause = clauseAround(message, spanAt(message, match.index, match.index + match[0].length));
    const wanted = match[0].replace(EXCLUSION_LEAD, '').replace(/\s+(?:please|thanks)$/i, '').trim();
    if (clause.text.length > 160 || /^(?:to|it|this|that)\b|\b(?:questions?|doubts?|complaints?)\b/i.test(wanted)) continue;
    points.push(suggestion('constraint', `Not wanted: ${wanted}`, match[0], { isExclusion: true }));
  }

  for (const [topic, label, pattern] of FEATURE_PATTERNS) {
    // "I sell on Instagram" describes the client. Only in marketing work does it say where to post.
    if (label === CHANNELS_LABEL && projectType !== 'marketing') continue;
    // For a content writer the blog is where the work goes, not something to build.
    if (label === 'Blog' && projectType === 'marketing') continue;
    for (const match of message.matchAll(pattern)) {
      if (!match[0].trim()) continue;
      const span = spanAt(message, match.index, match.index + match[0].trimEnd().length);
      if (isNegated(message, span)) continue;
      points.push(suggestion(topic, label, span.text));
      if (label !== COLOURS_LABEL && topic !== 'languages') break; // these are all kept, so two that clash can be compared
    }
  }
  for (const match of message.matchAll(MOOD_FEATURES)) {
    if (!points.some((point) => point.topic === 'feature' && match[0].includes(point.quote))) {
      points.push(suggestion('feature', 'What customers can do', match[0]));
    }
  }

  for (const pattern of CONTENT_OWNER_PATTERNS) {
    for (const match of message.matchAll(pattern)) points.push(suggestion('content_owner', 'Photos and text', match[0]));
  }
  for (const pattern of DATE_PATTERNS) {
    for (const match of message.matchAll(pattern)) points.push(suggestion('launch_date', 'Launch date', match[0]));
  }
  for (const [pattern, reason] of LOOSE_DATE_PATTERNS) {
    for (const match of message.matchAll(pattern)) points.push(suggestion('launch_date', 'Launch date', match[0], { isVague: true, reason }));
  }

  for (const pattern of COUNT_PATTERNS) {
    for (const match of message.matchAll(pattern)) {
      const isApproximate = APPROXIMATE.test(message.slice(0, match.index));
      const lead = isApproximate ? message.slice(0, match.index).match(APPROXIMATE)![0] : '';
      points.push(suggestion('scope_size', 'Amount of work', lead + match[0], {
        isVague: isApproximate, reason: isApproximate ? 'This is an estimate, so the final number can still grow.' : '',
      }));
    }
  }
  if (projectType === 'design') {
    for (const match of message.matchAll(new RegExp(LOOSE_COUNT, 'gi'))) points.push(suggestion('scope_size', 'Amount of work', match[0], { isVague: true, reason: 'This is not a number, and every extra design is extra work.' }));
    for (const match of message.matchAll(WHERE_USED_PATTERN)) if (saysWhereItIsUsed(match[0])) points.push(suggestion('file_formats', 'Where it will be used', match[0]));
  }
  if (projectType === 'video') {
    for (const match of message.matchAll(DURATION_PATTERN)) points.push(suggestion('duration', 'Length', match[0]));
  }

  for (const match of message.matchAll(BUDGET_PATTERN)) points.push(suggestion('budget', 'Budget', match[0]));
  for (const match of message.matchAll(FINISHED_PATTERN)) points.push(suggestion('finished_when', 'What counts as finished', match[0]));
  for (const match of message.matchAll(APPROVER_PATTERN)) points.push(suggestion('approver', 'Who approves the work', match[0]));
  for (const match of [...message.matchAll(REFERENCE_PATTERN), ...message.matchAll(COMPETITOR_PATTERN)]) {
    points.push(suggestion('look', 'Example to follow', match[0].replace(/[.,;:]+$/, ''), {
      isVague: true, reason: 'An example helps, but the client has not said which part of it they like.',
    }));
  }

  for (const vague of findVagueWords(message)) {
    points.push(suggestion(vague.word.topic, vague.word.label, vague.text, { isVague: true, reason: vague.word.consequence }));
  }

  return { projectType, points, questions: [], conflicts: [] };
}
