import { describe, expect, it } from 'vitest';
import { checkSuggestion } from '@/lib/review/evidenceGate';
import type { TopicId } from '@/lib/review/types';

const MESSAGE = 'I need a modern website for my bakery. 5 pages. Customers should book a table and order cakes online. We don’t want a chat feature. Budget 20k. We will send the photos. Live by 5 March.';
const claim = (topic: TopicId, label: string, quote: string, isExclusion = false) => {
  const result = checkSuggestion(MESSAGE, { topic, label, quote, isVague: false, isExclusion, reason: '' }, 'ai');
  return 'blocked' in result ? { status: 'blocked', label: result.blocked.reason } : { status: result.accepted.status, label: result.accepted.label };
};

describe('a real quote used to prove something else', () => {
  it.each<[TopicId, string, string]>([
    ['launch_date', 'Launch date', '5 pages'],
    ['budget', 'Budget', '5 pages'],
    ['content_owner', 'Client sends photos', '5 pages'],
    ['payments', 'Online payment', '5 pages'],
    ['hosting', 'Hosting is ready', 'order cakes online'],
    ['scope_size', 'Amount of work', 'Budget 20k'],
    ['look', 'Look', '5 pages'],
  ])('blocks %s with the quote of another point', (topic, label, quote) => {
    expect(claim(topic, label, quote).status).toBe('blocked');
  });

  it('drops a name that the quote does not back, and uses the client’s words', () => {
    expect(claim('feature', 'Home delivery', '5 pages')).toEqual({ status: 'confirmed', label: '5 pages' });
    expect(claim('feature', 'Online orders with home delivery', 'order cakes online').label).toBe('Order cakes online');
    expect(claim('constraint', 'Not wanted: a blog', 'We don’t want a chat feature', true).label).toBe('Not wanted: a chat feature');
  });

  it('keeps an honest name', () => {
    expect(claim('feature', 'Table booking', 'book a table').label).toBe('Table booking');
    expect(claim('feature', 'Online cake orders', 'order cakes online').label).toBe('Online cake orders');
    expect(claim('constraint', 'Not wanted: chat', 'We don’t want a chat feature', true).label).toBe('Not wanted: chat');
  });

  it('still accepts the real quote for each topic', () => {
    for (const [topic, quote] of [['launch_date', 'by 5 March'], ['budget', 'Budget 20k'], ['content_owner', 'We will send the photos'], ['scope_size', '5 pages']] as const) {
      expect(claim(topic, 'Point', quote).status, topic).toBe('confirmed');
    }
  });
});
