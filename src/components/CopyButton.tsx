'use client';

import { useEffect, useRef, useState } from 'react';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers and some in-app browsers block the clipboard, so copy from a hidden box instead.
    const box = document.createElement('textarea');
    box.value = text;
    box.setAttribute('readonly', '');
    box.style.position = 'fixed';
    box.style.opacity = '0';
    document.body.append(box);
    box.select();
    const copied = document.execCommand('copy');
    box.remove();
    return copied;
  }
}

interface CopyButtonProps {
  text: string;
  children: string;
  look?: 'main' | 'plain' | 'text';
  /** Says what is copied when the visible words are not enough on their own. */
  describedAs?: string;
}

export function CopyButton({ text, children, look = 'plain', describedAs }: CopyButtonProps) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    setState((await copyText(text)) ? 'copied' : 'failed');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 2500);
  };
  const words = { idle: children, copied: 'Copied', failed: 'Select the text and copy it' }[state];
  return (
    <button type="button" onClick={copy} className={`button-${look}`} aria-label={state === 'idle' ? describedAs : undefined}>
      <span aria-live="polite">{words}</span>
    </button>
  );
}
