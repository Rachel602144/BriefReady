'use client';

import { useEffect, useRef } from 'react';
import { sky } from '@/lib/sky/engine';
import { sea } from '@/lib/sky/sea';

/** The night sky behind every page. People who ask for less motion get the plain page and plain numbers. */
export function SkyBackground() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const water = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!canvas.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let isGone = false;
    if (water.current && sea.start(water.current)) water.current.style.opacity = '1';
    // Shapes are cut from the headline font, so it has to be there first.
    void document.fonts.ready.then(() => {
      if (isGone || !canvas.current) return;
      sky.start(canvas.current);
      if (sky.isRunning) document.documentElement.dataset.sky = 'on';
    });
    return () => {
      isGone = true;
      sky.stop();
      sea.stop();
      delete document.documentElement.dataset.sky;
    };
  }, []);
  return (
    <div aria-hidden="true" className="sky">
      <div className="sky-mood sky-calm" /><div className="sky-mood sky-danger" /><div className="sky-mood sky-warn" /><div className="sky-mood sky-safe" />
      <canvas ref={water} className="sea" />
      <canvas ref={canvas} className="absolute inset-0 size-full" />
    </div>
  );
}

export type Mood = 'calm' | 'danger' | 'warn' | 'safe';
export const setMood = (mood: Mood) => { document.documentElement.dataset.mood = mood; };
