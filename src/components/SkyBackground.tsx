'use client';

import { useEffect, useRef } from 'react';
import { sky } from '@/lib/sky/engine';
import { sea } from '@/lib/sky/sea';

/** The night sky behind every page. People who ask for less motion get the plain page and plain numbers. */
export function SkyBackground() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const water = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    // The client's page is a quick, light page for a phone. It needs no sky.
    if (!canvas.current || location.pathname.startsWith('/c/') || matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let isGone = false;
    if (water.current) sea.start(water.current);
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
      <div className="sky-mood sky-calm" /><div className="sky-mood sky-danger" /><div className="sky-mood sky-warn" /><div className="sky-mood sky-safe" /><div className="sky-water" />
      <canvas ref={water} className="sea" />
      <canvas ref={canvas} className="absolute inset-0 size-full" />
    </div>
  );
}

export type Mood = 'calm' | 'danger' | 'warn' | 'safe';
export const setMood = (mood: Mood) => { document.documentElement.dataset.mood = mood; };
/** Plain water for browsers that can't draw the sea. `share` is how much of the screen it covers, from the bottom up. */
export function setWater(share: number, isSlow = false) {
  const water = document.querySelector<HTMLElement>('.sky-water');
  if (!water) return;
  water.style.transition = isSlow ? 'transform 1.2s ease-in-out' : 'none';
  water.style.transform = `translateY(${((1 - share) * 100).toFixed(2)}%)`;
}
