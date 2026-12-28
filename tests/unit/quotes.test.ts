import { describe, expect, it } from 'vitest';
import { findQuote, isNegated, numbersIn } from '@/lib/review/quotes';

describe('findQuote', () => {
  const message = 'We don’t want online orders.\nJust  a “simple”   menu – and an app.';

  it('forgives letter case, curly quote marks, dashes and extra spaces', () => {
    expect(findQuote(message, "WE DON'T WANT online orders")?.text).toBe('We don’t want online orders');
    expect(findQuote(message, 'just a "simple" menu - and')?.text).toBe('Just  a “simple”   menu – and');
  });
  it('returns the client’s own characters and the right position', () => {
    const quote = findQuote(message, 'online orders')!;
    expect(message.slice(quote.start, quote.end)).toBe('online orders');
  });
  it('refuses words that are not there, changed words, and parts of words', () => {
    expect(findQuote(message, 'online payments')).toBeNull();
    expect(findQuote(message, 'want online ordering')).toBeNull();
    expect(findQuote('I am happy to talk', 'app')).toBeNull();
    expect(findQuote(message, '')).toBeNull();
    expect(findQuote(message, '…')).toBeNull();
  });
  it('refuses two separate parts joined together', () => {
    expect(findQuote('We need 5 pages. The site is for a bakery.', '5 pages for a bakery')).toBeNull();
  });
  it('keeps positions right with emoji and Hindi text', () => {
    const hindi = '🙏 नमस्ते, मुझे 5 pages की website चाहिए';
    const quote = findQuote(hindi, '5 pages की website')!;
    expect(hindi.slice(quote.start, quote.end)).toBe('5 pages की website');
  });
});

describe('isNegated', () => {
  const check = (message: string, words: string) => isNegated(message, findQuote(message, words)!);
  it('sees when the client says no', () => {
    expect(check('We don’t want online orders.', 'online orders')).toBe(true);
    expect(check('No blog please', 'blog')).toBe(true);
    expect(check('Make it without a login', 'login')).toBe(true);
    expect(check('A blog is not needed', 'blog')).toBe(true);
  });
  it('is not fooled by a no in another sentence or thought', () => {
    expect(check('We don’t have a site. We want online orders.', 'online orders')).toBe(false);
    expect(check('No blog, we want online orders', 'online orders')).toBe(false);
    expect(check('Not only a menu but also online orders', 'online orders')).toBe(false);
    expect(check('Finish no later than Friday', 'Friday')).toBe(false);
  });
});

describe('numbersIn', () => {
  it('treats five and 5 as the same, and reads Indian commas', () => {
    expect(numbersIn('five pages')).toEqual(new Set(['5']));
    expect(numbersIn('₹1,50,000')).toEqual(new Set(['150000']));
  });
});
