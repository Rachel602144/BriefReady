import { type RefObject, useEffect } from 'react';
import { type Mood, setMood } from '@/components/SkyBackground';

/** Sets the mood of the sky while a section is in the middle of the screen. */
export function useMood(section: RefObject<HTMLElement | null>, mood: Mood) {
  useEffect(() => {
    if (!section.current) return undefined;
    const observer = new IntersectionObserver(([entry]) => setMood(entry!.isIntersecting ? mood : 'calm'), { rootMargin: '-49% 0px -49% 0px' });
    observer.observe(section.current);
    return () => { observer.disconnect(); setMood('calm'); };
  }, [section, mood]);
}
