import type { CSSProperties } from 'react';

interface WordsProps {
  children: string;
  /** The part that matters most. It follows the first part, in colour. */
  accent?: string;
  tone?: 'amber' | 'leaf';
}

/** A headline that lands word by word. Screen readers and copying still get one normal sentence. */
export function Words({ children, accent, tone = 'amber' }: WordsProps) {
  const words = [...children.split(' ').map((word) => ({ word, isAccent: false })), ...(accent?.split(' ') ?? []).map((word) => ({ word, isAccent: true }))];
  return words.map(({ word, isAccent }, index) => (
    <span key={index}>
      {index > 0 && ' '}
      <span className={`word ${isAccent ? (tone === 'leaf' ? 'text-leaf' : 'text-amber') : ''}`} style={{ '--i': index } as CSSProperties}>{word}</span>
    </span>
  ));
}
