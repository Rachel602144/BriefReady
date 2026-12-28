'use client';

import { useLayoutEffect, useRef } from 'react';
import { type Behaviour, sky, type Tone } from '@/lib/sky/engine';

interface StarTextProps {
  children: string;
  tone: Tone;
  behaviour?: Behaviour;
  className?: string;
  testId?: string;
}

/**
 * Text drawn in stars. The real text is always in the page, for screen readers, for copying,
 * and for showing as normal when the sky is off.
 */
export function StarText({ children, tone, behaviour = 'solid', className = '', testId }: StarTextProps) {
  const element = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => (element.current ? sky.add(element.current, children, tone, behaviour) : undefined), [children, tone, behaviour]);
  return <span ref={element} data-testid={testId} className={`star-text star-${tone} ${className}`}>{children}</span>;
}
