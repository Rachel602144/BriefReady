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
