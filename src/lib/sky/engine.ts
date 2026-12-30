/**
 * A field of stars with real depth. You fly through it slowly, and fast when something happens.
 * The stars can gather into words and numbers, and burst apart again.
 * No library. The page works the same without it: it only draws what the text already says.
 * The graphics card draws the stars together with the sea. Where it can't, a plain canvas draws them.
 */

import { sea } from './sea';
import { MOST_STARS, NUMBERS_EACH } from './seaPainter';

type Triple = [number, number, number];
export type Tone = 'white' | 'amber' | 'sky' | 'rose' | 'leaf';
/** solid: settles. restless: never quite settles, for vague words. shatter: forms, then breaks. */
export type Behaviour = 'solid' | 'restless' | 'shatter';

interface Shape {
  element: HTMLElement;
  text: string;
  tone: Tone;
  behaviour: Behaviour;
  /** Where each star belongs, measured from the element's top left corner. */
  points: { x: number; y: number; isEdge: boolean }[];
  /** The space between two points. Bigger gaps need bigger stars, or the word looks thin. */
  gap: number;
  /** The size the text had when it was measured. Text that is hidden, or changes size, has to be measured again. */
  width: number;
  /** Where the text is on the screen in this frame. */
  box: DOMRect | null;
  changedAt: number;
  isVisible: boolean;
}

interface Star {
  x: number; y: number; vx: number; vy: number;
  size: number; depth: number; phase: number; tone: number; glow: number;
  shape: Shape | null; point: number; fallsUntil: number;
  /** A free star's place in space. The screen position follows from it: the smaller the distance, the closer the star. */
  worldX: number; worldY: number; distance: number; homeX: number; homeY: number;
  /** New stars fade in, so nobody sees them appear. */
  fade: number;
}

const COLOURS: Record<Tone, Triple> = { white: [235, 242, 255], amber: [255, 181, 71], sky: [127, 220, 255], rose: [255, 110, 135], leaf: [111, 232, 160] };
const TONES = Object.keys(COLOURS) as Tone[];
const WHITE = TONES.indexOf('white');
const SKY = TONES.indexOf('sky');
const TONE_NUMBERS = new Float32Array(TONES.flatMap((tone) => COLOURS[tone].map((part) => part / 255)));
const STARS_ON_LARGE_SCREEN = 3300;
const STARS_ON_PHONE = 1800;
/** Working out where every star goes may take this long per frame. The drawing itself is not counted. */
const MOST_WORK_MS = 5;
const FEWEST_STARS = 700;
const CURSOR_REACH = 85;
const SHATTER_AFTER_MS = 780;
const FALL_MS = 1500;
const NEAREST = 0.07;
const DRIFT = 0.00032;
const FULL_SPEED = 0.013;
const CRUISE_SPEED = 0.42;

class Sky {
  private canvas: HTMLCanvasElement | null = null;
  private pen: CanvasRenderingContext2D | null = null;
  private sprites: HTMLCanvasElement[] = [];
  private stars: Star[] = [];
  /** How every star looks in this frame: x, y, half length, half width, angle, tone, strength, 1 for a streak. */
  private readonly looks = new Float32Array(MOST_STARS * NUMBERS_EACH);
  private work = 0;
  /** How much of the speed and the glow is left after this frame. The same for all stars, so it is worked out once. */
  private readonly left = { held: 1, free: 1, falling: 1, glow: 1 };
  private shapes = new Set<Shape>();
  private width = 0;
  private height = 0;
  private cursor = { x: -999, y: -999 };
  private frame = 0;
  private lastTime = 0;
  private slowFrames = 0;
  private speed = 0;
  private isCruising = false;
  private lastScroll = 0;
  private waterline = Infinity;
  private stopListening: (() => void) | null = null;
  isRunning = false;

  start(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.pen = canvas.getContext('2d');
    if (!this.pen) return;
    this.sprites = TONES.map((tone) => glowSprite(COLOURS[tone]));
    this.resize();
    this.stars = Array.from({ length: this.width < 700 ? STARS_ON_PHONE : STARS_ON_LARGE_SCREEN }, () => this.newStar());

    const onResize = () => { this.resize(); for (const shape of this.shapes) this.measure(shape); };
    const onMove = (event: PointerEvent) => { if (event.pointerType === 'mouse') this.cursor = { x: event.clientX, y: event.clientY }; };
    const onLeave = () => { this.cursor = { x: -999, y: -999 }; };
    const onVisibility = () => { if (document.hidden) cancelAnimationFrame(this.frame); else { this.lastTime = 0; this.frame = requestAnimationFrame(this.tick); } };
    addEventListener('resize', onResize);
    addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    document.addEventListener('visibilitychange', onVisibility);
    this.stopListening = () => {
      removeEventListener('resize', onResize);
      removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
    };
    this.isRunning = true;
    for (const shape of this.shapes) this.measure(shape);
    this.frame = requestAnimationFrame(this.tick);
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.stopListening?.();
    this.isRunning = false;
  }

  /** Gathers stars into the text of an element. Returns a function that lets them go. */
  add(element: HTMLElement, text: string, tone: Tone, behaviour: Behaviour): () => void {
    const shape: Shape = { element, text, tone, behaviour, points: [], gap: 3, width: 0, box: null, changedAt: performance.now(), isVisible: false };
    this.shapes.add(shape);
    if (this.isRunning) this.measure(shape);
    return () => {
      this.shapes.delete(shape);
      this.letGo(shape, 5);
    };
  }

  /** A rush forwards that slows down by itself. 1 is full speed. */
  rush(strength = 1) { this.speed = Math.max(this.speed, strength); }

  /** While the AI reads, the stars keep rushing past. */
  cruise(isOn: boolean) { this.isCruising = isOn; }

  /** Throws nearby stars outwards from a box, as if it broke. */
  burst(box: DOMRect, tone: Tone, share = 0.3) {
    const free = this.stars.filter((star) => !star.shape).slice(0, Math.round(this.stars.length * share));
    for (const star of free) {
      star.x = box.left + Math.random() * box.width;
      star.y = box.top + Math.random() * box.height;
      const angle = Math.atan2(star.y - (box.top + box.height / 2), star.x - (box.left + box.width / 2)) + (Math.random() - 0.5);
      const speed = 3 + Math.random() * 13;
      star.vx = Math.cos(angle) * speed;
      star.vy = Math.sin(angle) * speed;
      star.tone = TONES.indexOf(tone);
      star.glow = 1;
    }
  }

  private newStar(distance = 0.12 + Math.random() * 0.88, fade = 1): Star {
    const depth = Math.random() ** 2;
    const homeX = Math.random() * this.width;
    const homeY = Math.random() * this.height;
    return {
      homeX, homeY, x: homeX, y: homeY, vx: 0, vy: 0, depth, phase: Math.random() * 6.28, distance, fade,
      worldX: (homeX - this.width / 2) * distance, worldY: (homeY - this.height * 0.46) * distance,
      size: 1.3 + depth * 2.6, tone: Math.random() < 0.14 ? SKY : WHITE, glow: 0, shape: null, point: 0, fallsUntil: 0,
    };
  }

  private resize() {
    if (!this.canvas || !this.pen) return;
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    this.width = innerWidth;
    this.height = innerHeight;
    this.canvas.width = Math.round(this.width * ratio);
    this.canvas.height = Math.round(this.height * ratio);
    this.pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  /** Draws the text off screen and notes where its ink is. */
  private measure(shape: Shape) {
    const { offsetWidth: width, offsetHeight: height } = shape.element;
    shape.width = width;
    const style = getComputedStyle(shape.element);
    const page = document.createElement('canvas');
    page.width = Math.max(1, width);
    page.height = Math.max(1, height);
    const ink = page.getContext('2d', { willReadFrequently: true });
    if (!ink || width < 2 || height < 2) return;
    ink.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    ink.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
    ink.textBaseline = 'alphabetic';
    const size = ink.measureText(shape.text);
    const baseline = (height + size.fontBoundingBoxAscent - size.fontBoundingBoxDescent) / 2;
    ink.fillText(shape.text, 0, baseline);
    const { data } = ink.getImageData(0, 0, page.width, page.height);
    const isInk = (x: number, y: number) => x >= 0 && y >= 0 && x < page.width && y < page.height && data[(Math.floor(y) * page.width + Math.floor(x)) * 4 + 3]! > 110;

    const budget = Math.round(this.stars.length * 0.58);
    let step = Math.max(1.9, parseFloat(style.fontSize) / 38);
    let points: Shape['points'] = [];
    do {
      points = [];
      for (let y = 0; y < page.height; y += step) {
        for (let x = 0; x < page.width; x += step) {
          if (!isInk(x, y)) continue;
          const reach = step * 1.1;
          const loose = step * 0.35;
          points.push({ x: x + (Math.random() - 0.5) * loose, y: y + (Math.random() - 0.5) * loose, isEdge: !isInk(x - reach, y) || !isInk(x + reach, y) || !isInk(x, y - reach) || !isInk(x, y + reach) });
        }
      }
      step *= 1.15;
    } while (points.length > budget);

    const isFirstTime = shape.points.length === 0;
    shape.points = points;
    shape.gap = step / 1.15;
    this.letGo(shape, 0);
    if (isFirstTime) shape.changedAt = performance.now();
    shape.isVisible = false;
  }

  private gather(shape: Shape) {
    // The nearest free stars would come from one side only. Taking every nth one pulls them in from everywhere.
    const free = this.stars.filter((star) => !star.shape);
    const count = Math.min(shape.points.length, free.length);
    const stride = free.length / Math.max(count, 1);
    const order = shape.points.map((_, position) => position);
    const tone = TONES.indexOf(shape.tone);
    for (let index = order.length - 1; index > 0; index--) {
      const other = Math.floor(Math.random() * (index + 1));
      [order[index], order[other]] = [order[other]!, order[index]!];
    }
    for (let index = 0; index < count; index++) {
      const star = free[Math.floor(index * stride)]!;
      star.shape = shape;
      star.point = order[index]!;
      star.fallsUntil = 0;
      star.tone = shape.points[star.point]!.isEdge && shape.tone === 'amber' ? WHITE : tone;
    }
  }

  private letGo(shape: Shape, force: number, falls = false) {
    const now = performance.now();
    for (const star of this.stars) {
      if (star.shape !== shape) continue;
      star.shape = null;
      const angle = Math.random() * 6.28;
      const speed = force * (0.3 + Math.random());
      star.vx += Math.cos(angle) * speed;
      star.vy += Math.sin(angle) * speed - (falls ? 2 : 0);
      star.fallsUntil = falls ? now + FALL_MS * (0.6 + Math.random() * 0.4) : 0;
      star.glow = 1;
    }
  }

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    const elapsed = this.lastTime ? now - this.lastTime : 16;
    this.lastTime = now;
    sea.prepare();
    // The plain white page covers everything, so there is nothing to draw yet.
    if (document.documentElement.dataset.plain === 'on') return;
    const start = performance.now();
    const pace = Math.min(elapsed / 16.7, 2.4);
    this.speed = Math.max(this.isCruising ? CRUISE_SPEED : 0, this.speed * 0.962 ** pace);
    const scrolled = Math.abs(scrollY - this.lastScroll);
    this.lastScroll = scrollY;
    if (scrolled < this.height) this.speed = Math.max(this.speed, Math.min(0.22, scrolled / 260));
    this.waterline = sea.waterline;

    this.left.held = 0.76 ** pace;
    this.left.free = 0.94 ** pace;
    this.left.falling = 0.985 ** pace;
    this.left.glow = 0.975 ** pace;
    for (const shape of this.shapes) {
      if (Math.abs(shape.element.offsetWidth - shape.width) > 1) this.measure(shape);
      const box = shape.element.getBoundingClientRect();
      const isOnScreen = box.bottom > 0 && box.top < this.height && box.width > 0;
      const age = now - shape.changedAt;
      const isBroken = shape.behaviour === 'shatter' && age > SHATTER_AFTER_MS;
      if (isOnScreen && !shape.isVisible && !isBroken && shape.points.length > 0) { shape.isVisible = true; this.gather(shape); }
      if ((!isOnScreen || isBroken) && shape.isVisible) { shape.isVisible = false; this.letGo(shape, isBroken ? 9 : 2, isBroken); }
      shape.box = box;
    }
    for (let index = 0; index < this.stars.length; index++) {
      this.move(this.stars[index]!, now, pace);
      this.look(this.stars[index]!, now, index * NUMBERS_EACH);
    }
    this.keepUp(elapsed, performance.now() - start);

    sea.frame(now, elapsed, this.looks, this.stars.length, TONE_NUMBERS);
    if (this.canvas) this.canvas.style.display = sea.isRunning ? 'none' : '';
    if (!sea.isRunning) this.paint();
  };

  private move(star: Star, now: number, pace: number) {
    const { left } = this;
    const box = star.shape?.box;
    if (star.shape && box) {
      const point = star.shape.points[star.point];
      if (!point) { star.shape = null; return; }
      const unrest = star.shape.behaviour === 'restless' ? 5.5 : 0.5;
      const goalX = box.left + point.x + Math.sin(now / 420 + star.phase * 3) * unrest;
      const goalY = box.top + point.y + Math.cos(now / 510 + star.phase * 5) * unrest;
      star.vx += (goalX - star.x) * 0.052 * pace;
      star.vy += (goalY - star.y) * 0.052 * pace;
      star.vx *= left.held;
      star.vy *= left.held;
    } else if (star.fallsUntil > now) {
      star.vy += 0.34 * pace;
      star.vx *= left.falling;
    } else {
      if (star.fallsUntil) { Object.assign(star, this.newStar(1, 0)); return; }
      star.distance -= (DRIFT + this.speed * FULL_SPEED) * pace;
      const homeX = this.width / 2 + star.worldX / star.distance;
      const homeY = this.height * 0.46 + star.worldY / star.distance;
      const isGone = star.distance < NEAREST || homeX < -40 || homeY < -40 || homeX > this.width + 40 || homeY > this.height + 40;
      if (isGone) { Object.assign(star, this.newStar(0.55 + Math.random() * 0.45, 0)); return; }
      star.x += homeX - star.homeX;
      star.y += homeY - star.homeY;
      star.homeX = homeX;
      star.homeY = homeY;
      star.fade = Math.min(1, star.fade + 0.02 * pace);
      star.vx *= left.free;
      star.vy *= left.free;
      star.vx += (star.homeX - star.x) * 0.0014 * pace;
      star.vy += (star.homeY - star.y) * 0.0014 * pace;
      star.glow *= left.glow;
      if (star.glow < 0.05 && star.tone !== WHITE && star.tone !== SKY) star.tone = WHITE;
    }

    const awayX = star.x - this.cursor.x;
    const awayY = star.y - this.cursor.y;
    const square = awayX * awayX + awayY * awayY;
    if (square < CURSOR_REACH * CURSOR_REACH && square > 0.01) {
      const distance = Math.sqrt(square);
      const push = (1 - distance / CURSOR_REACH) * 3.2 * pace;
      star.vx += (awayX / distance) * push;
      star.vy += (awayY / distance) * push;
    }

    star.x += star.vx * pace;
    star.y += star.vy * pace;
  }

  /** Works out how one star looks right now, and notes it down for whoever draws it. */
  private look(star: Star, now: number, at: number) {
    const { looks } = this;
    const twinkle = 0.72 + Math.sin(now / 700 + star.phase) * 0.28;
    const near = 1 - star.distance;
    let size = Math.min(5.5, 0.75 + star.size * 0.42 / Math.sqrt(star.distance));
    // Free stars stay faint, because people read text on top of them.
    let strength = ((0.12 + star.depth * 0.34 + near * near * 0.24) * twinkle + star.glow * 0.5) * star.fade;
    if (star.y > this.waterline) strength *= 0.3; // stars belong in the sky, not on the water
    if (star.shape) {
      const isEdge = star.shape.points[star.point]?.isEdge;
      size = Math.min(9, Math.max(3, star.shape.gap * (isEdge ? 1.05 : 1.2))) * (0.85 + star.depth * 0.35);
      strength = isEdge ? 1 : 0.72 * twinkle + 0.28;
    } else if (star.fallsUntil > now) {
      strength = Math.min(1, (star.fallsUntil - now) / 700);
      size = 4.5;
    }
    let { x, y } = star;
    let halfLength = size;
    let halfWidth = size;
    let angle = 0;
    let isStreak = 0;

    if (!star.shape && this.speed > 0.05 && star.fallsUntil <= now) {
      // At speed a star is a line that points away from the middle of the screen.
      const before = star.distance + this.speed * 0.075;
      const alongX = star.worldX / star.distance - star.worldX / before;
      const alongY = star.worldY / star.distance - star.worldY / before;
      const length = Math.sqrt(alongX * alongX + alongY * alongY);
      if (length > 3) {
        isStreak = 1;
        halfLength = length / 2;
        halfWidth = Math.min(1.7, 0.5 + size * 0.24);
        angle = Math.atan2(alongY, alongX);
        x -= alongX / 2;
        y -= alongY / 2;
        strength = Math.min(0.9, strength * (0.8 + this.speed));
      }
    }
    if (!isStreak) {
      const speed = star.vx * star.vx + star.vy * star.vy;
      if (speed > 21) {
        const stretch = Math.min(5, 1 + Math.sqrt(speed) * 0.11);
        angle = Math.atan2(star.vy, star.vx);
        halfLength = size * stretch * 0.75;
        halfWidth = size / 2;
        x -= Math.cos(angle) * size * stretch * 0.25;
        y -= Math.sin(angle) * size * stretch * 0.25;
      }
    }
    looks[at] = x;
    looks[at + 1] = y;
    looks[at + 2] = halfLength;
    looks[at + 3] = halfWidth;
    looks[at + 4] = angle;
    looks[at + 5] = star.tone;
    looks[at + 6] = Math.min(1, strength);
    looks[at + 7] = isStreak;
  }

  /** The simple way, for browsers without a graphics card. */
  private paint() {
    const { pen, looks } = this;
    if (!pen) return;
    pen.clearRect(0, 0, this.width, this.height);
    pen.globalCompositeOperation = 'lighter';
    for (let index = 0; index < this.stars.length; index++) {
      const [x, y, halfLength, halfWidth, angle, tone, strength, isStreak] = looks.subarray(index * NUMBERS_EACH, (index + 1) * NUMBERS_EACH) as unknown as [number, number, number, number, number, number, number, number];
      pen.globalAlpha = strength;
      if (isStreak) {
        const alongX = Math.cos(angle) * halfLength;
        const alongY = Math.sin(angle) * halfLength;
        pen.strokeStyle = `rgb(${COLOURS[TONES[tone]!].join()})`;
        pen.lineWidth = halfWidth * 1.4;
        pen.beginPath();
        pen.moveTo(x - alongX, y - alongY);
        pen.lineTo(x + alongX, y + alongY);
        pen.stroke();
      } else if (angle) {
        pen.save();
        pen.translate(x, y);
        pen.rotate(angle);
        pen.drawImage(this.sprites[tone]!, -halfLength, -halfWidth, halfLength * 2, halfWidth * 2);
        pen.restore();
      } else pen.drawImage(this.sprites[tone]!, x - halfLength, y - halfWidth, halfLength * 2, halfWidth * 2);
    }
  }

  /** On a slow computer, fewer stars and a smooth page are better than all of them. */
  private keepUp(elapsed: number, work: number) {
    this.work = this.work * 0.95 + work * 0.05;
    // With a graphics card only our own work counts. Without one, drawing is the slow part, and it shows in the time between frames.
    const isSlow = sea.isRunning ? this.work > MOST_WORK_MS : elapsed > 27 && elapsed < 400 && document.hasFocus();
    this.slowFrames = isSlow ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 2);
    if (this.slowFrames < 24 || this.stars.length <= FEWEST_STARS) return;
    this.slowFrames = 0;
    this.stars.length = Math.max(FEWEST_STARS, Math.round(this.stars.length * 0.75));
    for (const shape of this.shapes) this.measure(shape);
  }
}

function glowSprite(parts: Triple): HTMLCanvasElement {
  const colour = parts.join();
  const sprite = document.createElement('canvas');
  sprite.width = 32;
  sprite.height = 32;
  const pen = sprite.getContext('2d')!;
  const glow = pen.createRadialGradient(16, 16, 0, 16, 16, 16);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.2, `rgba(${colour},1)`);
  glow.addColorStop(0.45, `rgba(${colour},0.35)`);
  glow.addColorStop(1, `rgba(${colour},0)`);
  pen.fillStyle = glow;
  pen.fillRect(0, 0, 32, 32);
  return sprite;
}

export const sky = new Sky();
