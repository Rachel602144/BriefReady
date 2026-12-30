import { sky } from './engine';
import { sea } from './sea';

/**
 * The first screen starts as an ordinary white page, the way every project starts.
 * Then it breaks into 81 pieces, one for each project the message could mean. Each piece becomes a sheet on the sea,
 * or a part of the number where the sea cannot be drawn.
 * The buttons and the text underneath are the real ones all along. Only the look changes.
 */

const SIDE = 9; // 9 by 9 is 81
const FLIGHT_MS = 1500;
const WAVE_MS = 240;
const SETTLED_MS = 2600;

export const isPlain = () => document.documentElement.dataset.plain === 'on';

/**
 * Runs before the first paint, so nobody sees the page change its mind. Work in progress always opens straight away.
 * Programs that only take a picture of the page can't pick a price, so they get it without the opening.
 */
export const PLAIN_START_SCRIPT = `try{if(location.pathname==='/'&&!location.hash&&!navigator.webdriver&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!localStorage.getItem('briefready:last-review')&&!localStorage.getItem('briefready:draft'))document.documentElement.dataset.plain='on'}catch(e){}`;

const between = (low: number, high: number) => low + Math.random() * (high - low);

export function breakPage(from?: { x: number; y: number }) {
  if (!isPlain()) return;
  const root = document.documentElement;
  const width = root.clientWidth;
  const height = innerHeight;
  const start = from ?? { x: width / 2, y: height / 2 };

  // Every text and button on the white page, and where it is. A piece only gets copies of what it really shows.
  const items = [...document.querySelectorAll<HTMLElement>('[data-plain-item]')].map((item) => ({ item, box: item.getBoundingClientRect() })).filter(({ box }) => box.width > 0);

  const overlay = document.createElement('div');
  overlay.className = 'break-overlay';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.inert = true;
  const pieces = Array.from({ length: SIDE * SIDE }, (_, index) => {
    const left = Math.round(((index % SIDE) * width) / SIDE);
    const top = Math.round((Math.floor(index / SIDE) * height) / SIDE);
    const right = Math.round((((index % SIDE) + 1) * width) / SIDE);
    const bottom = Math.round(((Math.floor(index / SIDE) + 1) * height) / SIDE);
    const element = document.createElement('div');
    element.className = 'break-piece';
    element.style.cssText = `left:${left}px;top:${top}px;width:${right - left}px;height:${bottom - top}px`;
    const shown = items.filter(({ box }) => box.right > left && box.left < right && box.bottom > top && box.top < bottom);
    if (shown.length > 0) {
      const view = document.createElement('div');
      view.className = 'plain-copy';
      view.innerHTML = '<div data-plain-part></div>';
      for (const { item, box } of shown) {
        const twin = item.cloneNode(true) as HTMLElement;
        twin.removeAttribute('id');
        twin.style.cssText = `position:absolute;margin:0;left:${box.left - left}px;top:${box.top - top}px;width:${Math.ceil(box.width) + 1}px;height:${box.height}px`;
        view.firstElementChild!.append(twin);
      }
      element.append(view);
    }
    overlay.append(element);
    return { element, x: (left + right) / 2, y: (top + bottom) / 2 };
  });
  document.body.append(overlay);
  delete root.dataset.plain;
  root.dataset.breaking = 'on';

  // One frame later the page underneath has its new number, which is where the pieces go.
  requestAnimationFrame(() => {
    const goal = document.querySelector('[data-star-goal]')?.getBoundingClientRect();
    const isGoalShown = goal && goal.width > 0 && goal.top < height;
    const target = isGoalShown ? goal : new DOMRect(width * 0.3, height * 0.3, width * 0.4, height * 0.2);
    const farthest = Math.hypot(width, height);
    const landing = scrollY < 40 ? sea.landing() : null;
    if (landing) sea.landAfter(FLIGHT_MS * 0.97 + WAVE_MS * 0.5);
    pieces.forEach((piece, index) => {
      const outX = piece.x - width / 2;
      const outY = piece.y - height / 2;
      // The far pieces take the far places, so the sheets do not cross each other on the way.
      const place = landing?.[landing.length - 1 - index];
      const toX = (place ? place.x : target.left + target.width * between(0.12, 0.88)) - piece.x;
      const toY = (place ? place.y : target.top + target.height * between(0.15, 0.85)) - piece.y;
      const size = place ? `${(place.width / (width / SIDE)).toFixed(3)},${(place.height / (height / SIDE)).toFixed(3)}` : '0.03,0.03';
      const turn = `${between(-1, 1).toFixed(2)},${between(-1, 1).toFixed(2)},${between(-0.4, 0.4).toFixed(2)}`;
      piece.element.animate([
        { transform: 'translate3d(0,0,0) rotate3d(0,0,1,0deg) scale(1)', opacity: 1, easing: 'cubic-bezier(0.2,0.9,0.3,1)' },
        { offset: 0.2, transform: `translate3d(${outX * 0.07}px,${outY * 0.07}px,0) rotate3d(${turn},${between(-9, 9)}deg) scale(0.97)`, opacity: 1, easing: 'ease-in-out' },
        { offset: 0.34, transform: `translate3d(${outX * 0.1}px,${outY * 0.1}px,20px) rotate3d(${turn},${between(-14, 14)}deg) scale(0.95)`, opacity: 1, easing: 'cubic-bezier(0.4,0,0.6,1)' },
        { offset: 0.64, transform: `translate3d(${outX * 0.42 + toX * 0.2}px,${outY * 0.42 + toY * 0.2}px,${between(20, 260)}px) rotate3d(${turn},${between(90, 200)}deg) scale(0.62)`, opacity: 1, easing: 'cubic-bezier(0.6,0,0.8,0.6)' },
        { transform: `translate3d(${toX}px,${toY}px,0) rotate3d(${turn},360deg) scale(${size})`, opacity: place ? 1 : 0.9 },
      ], { duration: FLIGHT_MS, delay: (Math.hypot(piece.x - start.x, piece.y - start.y) / farthest) * WAVE_MS, fill: 'both' });
    });
    setTimeout(() => sky.rush(1), FLIGHT_MS * 0.42);
    setTimeout(() => {
      if (landing) overlay.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260 }).onfinish = () => overlay.remove(); else overlay.remove();
      if (isGoalShown && !landing) sky.burst(target, 'amber', 0.12);
    }, FLIGHT_MS + WAVE_MS);
    setTimeout(() => { delete root.dataset.breaking; }, SETTLED_MS);
  });
}
