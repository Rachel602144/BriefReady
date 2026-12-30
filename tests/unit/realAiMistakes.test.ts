import { describe, expect, it } from 'vitest';
import { reviewRequest } from '@/lib/review/reviewRequest';
import type { ProjectType, SuggestedPoint, TopicId } from '@/lib/review/types';

/** Mistakes the real Gemini made on the live site on 29 December 2026. Each one got past the first version of the check. */
const point = (topic: TopicId, label: string, quote: string, more: Partial<SuggestedPoint> = {}): SuggestedPoint => ({ topic, label, quote, isVague: false, isExclusion: false, reason: '', ...more });
const review = (message: string, projectType: ProjectType, points: SuggestedPoint[]) => reviewRequest(message, { model: 'real', result: { projectType, points, questions: [], conflicts: [] } });

describe('mistakes the real AI made', () => {
  const GROOMING = 'hey so my cousin said you make sites. i run a pet grooming place in pune and we get most customers thru word of mouth. thinking of something clean, not too fancy. how much would it be?';
  const grooming = review(GROOMING, 'website', [
    point('project_type', 'pet grooming place', 'pet grooming place'), point('audience', 'Audience', 'in pune'),
    point('look', 'Look and style', 'not too fancy', { isExclusion: true }),
  ]);

  it('files "quickly" as the deadline of a website, not its length', () => {
    const { points } = review('I need a modern website for my bakery. 5 pages. Need it quickly.', 'website', [point('duration', 'Length', 'quickly', { isVague: true })]);
    expect(points.some(({ topic }) => topic === 'duration')).toBe(false);
    expect(points.filter(({ topic }) => topic === 'launch_date')).toHaveLength(1);
  });
  it('does not call a taste a confirmed look', () => {
    const looks = grooming.points.filter(({ topic }) => topic === 'look');
    expect(looks).toHaveLength(1);
    expect(looks[0]).toMatchObject({ status: 'unclear', isExclusion: false });
    expect(looks[0]!.quotes.map(({ text }) => text)).toEqual(['clean', 'not too fancy']);
  });
  it('does not take a city for an audience', () => {
    expect(grooming.points.some(({ topic }) => topic === 'audience')).toBe(false);
    expect(grooming.blocked[0]?.reason).toContain('who it is for');
  });
  it('does not take the client’s business for the thing to build', () => {
    expect(grooming.points.find(({ topic, status }) => topic === 'project_type' && status === 'confirmed')?.quotes[0]?.text).toBe('sites');
  });

  it('keeps a second budget, even when the AI called it vague', () => {
    const { points, conflicts } = review('Our budget is Rs 15,000 for an online clothing store. Budget can go up to 50,000 if needed.', 'online_store', [
      point('budget', 'Budget', 'Rs 15,000'), point('budget', 'Budget', 'Budget can go up to 50,000 if needed', { isVague: true }),
    ]);
    expect(conflicts).toHaveLength(1);
    expect(points.filter(({ topic }) => topic === 'budget').map(({ status }) => status)).toEqual(['unclear', 'unclear']);
  });
  it('does not ask how much work it is when the client gave the numbers', () => {
    const { points } = review('Need 10 Instagram posts and 4 reels per month for our yoga studio.', 'marketing', [point('deliverable', '10 Instagram posts', '10 Instagram posts'), point('deliverable', '4 reels', '4 reels')]);
    expect(points.some(({ topic, status }) => topic === 'scope_size' && status === 'missing')).toBe(false);
  });
  it('does not list the client’s own business as a feature', () => {
    const { blocked } = review(GROOMING, 'website', [point('main_job', 'Pet grooming place', 'pet grooming place')]);
    expect(blocked[0]?.reason).toContain('business');
  });

  const HOMESTAY = 'We run a homestay in Coorg with 4 rooms and want people to book directly instead of paying commission to big sites.';
  it('does not count hotel rooms as pages', () => {
    const { points, blocked } = review(HOMESTAY, 'website', [point('scope_size', 'Page count', 'homestay in Coorg with 4 rooms')]);
    expect(points.some(({ topic, status }) => topic === 'scope_size' && status !== 'missing')).toBe(false);
    expect(blocked[0]?.reason).toContain('amount of work');
  });
  it('keeps a wish that shares a sentence with the business', () => {
    const { points } = review(HOMESTAY, 'website', [point('main_job', 'Direct booking', 'want people to book directly')]);
    expect(points.find(({ topic }) => topic === 'main_job')).toMatchObject({ status: 'confirmed' });
  });
  it('does not list a question to the freelancer as a point', () => {
    const { points, blocked } = review('An app for tractors. Cost effective solution needed. Let me know timeline.', 'mobile_app', [
      point('launch_date', 'Launch date', 'Let me know timeline', { isVague: true }), point('constraint', 'Cost effective', 'Cost effective', { isVague: true }),
    ]);
    expect(blocked[0]?.reason).toContain('asking you');
    expect(points.filter(({ quotes }) => quotes.some(({ text }) => text === 'Cost effective'))).toMatchObject([{ topic: 'budget', status: 'unclear' }]);
  });
  it('does not list the same amounts twice', () => {
    const { points } = review('Mere gym ke liye hafte me 3 reels aur 2 posts.', 'marketing', [point('feature', '3 reels aur 2 posts', 'hafte me 3 reels aur 2 posts')]);
    expect(points.filter(({ topic }) => topic === 'feature')).toHaveLength(1);
    expect(points.filter(({ topic }) => topic === 'scope_size')).toHaveLength(0);
  });

  it('does not take "2 per week" for a start date', () => {
    const { points, blocked } = review('Write 8 blog articles, 1200 words each, 2 per week starting 4 January.', 'marketing', [
      point('launch_date', 'Start date', '2 per week'), point('launch_date', 'Start date', 'starting 4 January'),
    ]);
    expect(blocked.map(({ claimedQuote }) => claimedQuote)).toEqual(['2 per week']);
    expect(points.filter(({ topic, status }) => topic === 'launch_date' && status === 'confirmed').flatMap(({ quotes }) => quotes.map(({ text }) => text)).join()).toContain('4 January');
  });
  it('does not take a deadline for the way the work is judged', () => {
    const { points } = review('Portfolio website, only 1 page. Finish within 10 days.', 'website', [point('finished_when', 'What counts as finished', '10 days')]);
    expect(points.find(({ topic }) => topic === 'finished_when')).toMatchObject({ status: 'missing' });
    expect(points.find(({ topic }) => topic === 'launch_date')).toMatchObject({ status: 'confirmed' });
  });
  it('still accepts a real test of the work, even with a time in it', () => {
    const { points } = review('Done when the site has worked for 7 days after launch.', 'website', [point('finished_when', 'What counts as finished', 'Done when the site has worked for 7 days after launch')]);
    expect(points.find(({ topic }) => topic === 'finished_when')).toMatchObject({ status: 'confirmed' });
  });

  it('does not take a question for an agreement', () => {
    const { points } = review('Edit my podcast. 6 episodes. I will send raw audio. 2 rounds of changes included?', 'video', [
      point('revisions', 'Rounds of changes', '2 rounds of changes'), point('scope_size', 'Page count', '6 episodes'),
    ]);
    expect(points.find(({ topic }) => topic === 'revisions')).toMatchObject({ status: 'unclear', reason: 'The client is asking about this, so it is not agreed yet.' });
    expect(points.find(({ topic }) => topic === 'scope_size')).toMatchObject({ status: 'confirmed', label: 'Amount of work' });
    expect(points.find(({ topic }) => topic === 'content_owner')).toMatchObject({ status: 'confirmed' });
  });
  it('still confirms what a client orders in a question', () => {
    const { points } = review('Can you build a website with 5 pages by 12 May?', 'website', [point('scope_size', 'Page count', '5 pages')]);
    expect(points.filter(({ status }) => status === 'confirmed').map(({ topic }) => topic)).toEqual(expect.arrayContaining(['scope_size', 'launch_date']));
  });
  it('sees when only half of the material is ready', () => {
    const { points } = review('Redesign our brochure. Text is ready, photos are not. Print deadline is 8 January.', 'design', [point('content_owner', 'Photos and text', 'Text is ready')]);
    const content = points.find(({ topic }) => topic === 'content_owner');
    expect(content).toMatchObject({ status: 'unclear' });
    expect(content!.quotes[0]!.text).toBe('Text is ready, photos are not');
  });
  it('does not call a budget agreed when it can go higher', () => {
    const { points } = review('I want a website. Budget is 20,000 but can go higher for the right person.', 'website', [point('budget', 'Budget', 'Budget is 20,000')]);
    expect(points.find(({ topic }) => topic === 'budget')).toMatchObject({ status: 'unclear' });
  });
  it('reads "40 hazar" as 40,000, and "every night" as how often', () => {
    const { points, blocked } = review('Script that runs every night. Budget 40 hazar.', 'automation', [point('budget', 'Budget ₹40,000', '40 hazar'), point('launch_date', 'Delivery date', 'every night', { isVague: true })]);
    expect(points.find(({ topic }) => topic === 'budget')).toMatchObject({ status: 'confirmed' });
    expect(points.find(({ topic }) => topic === 'launch_date')).toMatchObject({ status: 'missing' });
    expect(blocked).toHaveLength(1);
  });
  it('does not carry a "no" over to the next thought', () => {
    const { blocked } = review('App for my tiffin service. No online payment, they pay me cash every month.', 'mobile_app', [point('payments', 'Cash payment', 'they pay me cash every month')]);
    expect(blocked).toHaveLength(0);
  });

  it('never cuts "5 rs" out of "1.5 rs"', () => {
    const { points } = review('Writer for our travel blog, 10 articles a month. We pay 1.5 rs per word.', 'marketing', [point('payments', 'Taking payments', '1.5 rs per word')]);
    expect(points.some(({ topic }) => topic === 'payments')).toBe(false);
    expect(points.find(({ topic }) => topic === 'budget')!.quotes[0]!.text).toContain('1.5 rs per word');
    expect(points.find(({ topic }) => topic === 'budget')!.quotes).toHaveLength(1);
  });
  it('knows a wedding day from a deadline', () => {
    const { points, conflicts } = review('My daughter is getting married on 14 Feb. Need an invitation card. Should be ready by 10 January.', 'design', [point('launch_date', 'Delivery date', 'ready by 10 January')]);
    expect(conflicts).toHaveLength(0);
    expect(points.filter(({ topic, status }) => topic === 'launch_date' && status === 'confirmed')).toHaveLength(1);
  });
  it('knows who approves leave from who approves the work', () => {
    const { points } = review('A tool to track leave requests. Employees apply, managers approve.', 'web_app', [point('approver', 'Who approves', 'managers approve')]);
    expect(points.some(({ topic }) => topic === 'approver')).toBe(false);
    expect(review('A brochure. The trustees have to approve it.', 'design', [point('approver', 'Who approves', 'The trustees have to approve it')]).points.find(({ topic }) => topic === 'approver')).toMatchObject({ status: 'confirmed' });
  });
  it('does not confirm a number when the client gives two', () => {
    const { points } = review('Need a one page site for my dental clinic, or maybe 3 pages, you tell me.', 'website', [point('scope_size', 'Page count', 'one page site')]);
    expect(points.filter(({ topic }) => topic === 'scope_size').every(({ status }) => status === 'unclear')).toBe(true);
  });
  it('does not turn a problem into a feature', () => {
    const { points } = review('website down, customers cant order, please fix today', 'website', [point('feature', 'Ordering', 'customers cant order')]);
    expect(points.find(({ topic }) => topic === 'feature')).toMatchObject({ status: 'unclear' });
  });
  it('does not turn a hard fact of life into something unwanted', () => {
    const { points } = review('App for farmers. Farmers may not have internet all the time. Start with Nashik only.', 'mobile_app', [
      point('constraint', 'Not wanted: internet', 'Farmers may not have internet all the time', { isExclusion: true }), point('audience', 'Region', 'Start with Nashik only'),
    ]);
    const limits = points.filter(({ topic }) => topic === 'constraint');
    expect(limits.map(({ status, isExclusion, label }) => [status, isExclusion, label])).toEqual([['confirmed', false, 'Start with Nashik only'], ['unclear', false, 'Farmers may not have internet all the time']]);
  });
  it('takes the type of project from the AI, and keeps the length', () => {
    const { points } = review('We want a 2 minute explainer video for our app.', 'video', [point('deliverable', '2 minute explainer video', '2 minute explainer video')]);
    expect(points.some(({ topic }) => topic === 'project_type')).toBe(false);
    expect(points.find(({ topic }) => topic === 'duration')).toMatchObject({ status: 'confirmed' });
  });
  it('understands "jaldi nahi" and "how soon"', () => {
    const logo = review('Purana logo accha nahi lagta. Naya logo chahiye. Jaldi nahi hai.', 'design', []);
    expect(logo.points.find(({ topic }) => topic === 'launch_date')!.quotes[0]!.text).toBe('Jaldi nahi hai');
    expect(logo.points.find(({ topic }) => topic === 'look')).toMatchObject({ status: 'missing' });
    // The AI filed "use it on the shop sign" under who owns the logo, and "a few options" was not seen as open.
    const cafe = review('I need a logo for my cafe. Please send a few options. We will use it on the shop sign and on Instagram. We need it before we open.', 'design', [point('usage_rights', 'Sign and Instagram use', 'use it on the shop sign and on Instagram')]);
    expect(cafe.blocked).toHaveLength(0);
    expect(cafe.points.filter(({ quotes }) => quotes.length > 0).map(({ label, status, quotes }) => [label, status, quotes[0]!.text])).toEqual([
      ['Type of project', 'confirmed', 'logo for my cafe'], ['Where it will be used', 'confirmed', 'use it on the shop sign and on Instagram'],
      ['Number of designs', 'unclear', 'a few options'], ['Delivery date', 'unclear', 'before we open'],
    ]);
    // Another model filed the same words under where a logo "must run", and the options under what is delivered. Each fact is listed once.
    const again = review('I need a logo for my cafe. Please send a few options. We will use it on the shop sign and on Instagram.', 'design', [
      point('deliverable', 'Logo for cafe', 'logo for my cafe'), point('deliverable', 'A few options', 'send a few options', { isVague: true }), point('platforms', 'Where it must run', 'shop sign and on Instagram'),
    ]);
    expect(again.points.filter(({ quotes }) => quotes.length > 0).map(({ label, status }) => [label, status])).toEqual([['Logo for cafe', 'confirmed'], ['Where it will be used', 'confirmed'], ['Number of designs', 'unclear']]);
    expect(review('Send me the logo as PNG and SVG.', 'design', []).points.find(({ topic }) => topic === 'file_formats')).toMatchObject({ label: 'File formats', status: 'confirmed' });
    expect(review('Scrape 500 prices daily and put in google sheet. How soon can you do?', 'automation', []).points.filter(({ status }) => status !== 'missing').map(({ topic }) => topic)).not.toEqual(expect.arrayContaining(['launch_date']));
  });

  it('files the output of a script as a feature, not as a delivery', () => {
    const { points } = review('Scrape prices of 500 products every day and put in google sheet.', 'automation', [point('delivery', 'Google Sheet', 'put in google sheet')]);
    expect(points.find(({ quotes }) => quotes[0]?.text === 'put in google sheet')).toMatchObject({ topic: 'feature', status: 'confirmed' });
  });

  it('knows "quickly" is a deadline, not a way of delivering', () => {
    const { points, blocked } = review('I need a modern website for my bakery. 5 pages. Need it quickly.', 'website', [point('delivery', 'Quick delivery', 'quickly', { isVague: true })]);
    expect(blocked).toHaveLength(0);
    expect(points.filter(({ quotes }) => quotes.some(({ text }) => text === 'quickly'))).toMatchObject([{ topic: 'launch_date', label: 'Launch date' }]);
  });

  it('still confirms real looks, audiences and lengths', () => {
    const { points } = review('Video for parents, 90 seconds, black and gold, elegant.', 'video', [
      point('look', 'Look', 'black and gold'), point('look', 'Look', 'elegant'), point('audience', 'Audience', 'for parents'), point('duration', 'Length', '90 seconds'),
    ]);
    const status = (topic: TopicId) => points.filter((entry) => entry.topic === topic).map((entry) => entry.status);
    expect(status('look')).toEqual(['confirmed', 'unclear']);
    expect(status('audience')).toEqual(['confirmed']);
    expect(status('duration')).toEqual(['confirmed']);
  });
});
