/**
 * A field of stars that can gather into words and numbers, and burst apart again.
 * Plain canvas, no library. The page works the same without it: it only draws what the text already says.
 */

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
  changedAt: number;
  isVisible: boolean;
}

interface Star {
  x: number; y: number; vx: number; vy: number;
  size: number; depth: number; phase: number; tone: Tone; glow: number;
  shape: Shape | null; point: number; fallsUntil: number;
  /** Where a free star drifts back to, so the sky stays evenly filled. */
  homeX: number; homeY: number;
}

const COLOURS: Record<Tone, string> = { white: '235,242,255', amber: '255,181,71', sky: '127,220,255', rose: '255,110,135', leaf: '111,232,160' };
const STARS_ON_LARGE_SCREEN = 3400;
const STARS_ON_PHONE = 1700;
const FEWEST_STARS = 700;
const CURSOR_REACH = 85;
const SHATTER_AFTER_MS = 780;
const FALL_MS = 1500;

class Sky {
  private canvas: HTMLCanvasElement | null = null;
  private pen: CanvasRenderingContext2D | null = null;
  private sprites = new Map<Tone, HTMLCanvasElement>();
  private stars: Star[] = [];
  private shapes = new Set<Shape>();
  private width = 0;
  private height = 0;
  private cursor = { x: -999, y: -999 };
  private frame = 0;
  private lastTime = 0;
  private slowFrames = 0;
  private isSwirling = false;
  private stopListening: (() => void) | null = null;
  isRunning = false;

  start(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.pen = canvas.getContext('2d');
    if (!this.pen) return;
    for (const tone of Object.keys(COLOURS) as Tone[]) this.sprites.set(tone, glowSprite(COLOURS[tone]));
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
    const shape: Shape = { element, text, tone, behaviour, points: [], gap: 3, changedAt: performance.now(), isVisible: false };
    this.shapes.add(shape);
    if (this.isRunning) this.measure(shape);
    return () => {
      this.shapes.delete(shape);
      this.letGo(shape, 5);
    };
  }

  /** While the AI reads, the sky turns around the message. */
  swirl(isOn: boolean) { this.isSwirling = isOn; }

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
      star.tone = tone;
      star.glow = 1;
    }
  }

  private newStar(): Star {
    const depth = Math.random() ** 2;
    const homeX = Math.random() * this.width;
    const homeY = Math.random() * this.height;
    return {
      homeX, homeY, x: homeX, y: homeY, vx: 0, vy: 0, depth, phase: Math.random() * 6.28,
      size: 1.3 + depth * 2.6, tone: Math.random() < 0.14 ? 'sky' : 'white', glow: 0, shape: null, point: 0, fallsUntil: 0,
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
    const box = shape.element.getBoundingClientRect();
    const style = getComputedStyle(shape.element);
    const page = document.createElement('canvas');
    page.width = Math.max(1, Math.ceil(box.width));
    page.height = Math.max(1, Math.ceil(box.height));
    const ink = page.getContext('2d', { willReadFrequently: true });
    if (!ink || box.width < 2 || box.height < 2) return;
    ink.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    ink.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
    ink.textBaseline = 'alphabetic';
    const size = ink.measureText(shape.text);
    const baseline = (box.height + size.fontBoundingBoxAscent - size.fontBoundingBoxDescent) / 2;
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
    for (let index = order.length - 1; index > 0; index--) {
      const other = Math.floor(Math.random() * (index + 1));
      [order[index], order[other]] = [order[other]!, order[index]!];
    }
    for (let index = 0; index < count; index++) {
      const star = free[Math.floor(index * stride)]!;
      star.shape = shape;
      star.point = order[index]!;
      star.fallsUntil = 0;
      star.tone = shape.points[star.point]!.isEdge && shape.tone === 'amber' ? 'white' : shape.tone;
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
    const pen = this.pen;
    if (!pen) return;
    const elapsed = this.lastTime ? now - this.lastTime : 16;
    this.lastTime = now;
    this.keepUp(elapsed);
    const pace = Math.min(elapsed / 16.7, 2.4);

    const boxes = new Map<Shape, DOMRect>();
    for (const shape of this.shapes) {
      const box = shape.element.getBoundingClientRect();
      const isOnScreen = box.bottom > 0 && box.top < this.height && box.width > 0;
      const age = now - shape.changedAt;
      const isBroken = shape.behaviour === 'shatter' && age > SHATTER_AFTER_MS;
      if (isOnScreen && !shape.isVisible && !isBroken && shape.points.length > 0) { shape.isVisible = true; this.gather(shape); }
      if ((!isOnScreen || isBroken) && shape.isVisible) { shape.isVisible = false; this.letGo(shape, isBroken ? 9 : 2, isBroken); }
      boxes.set(shape, box);
    }

    pen.clearRect(0, 0, this.width, this.height);
    pen.globalCompositeOperation = 'lighter';
    for (const star of this.stars) {
      this.move(star, boxes, now, pace);
      this.draw(pen, star, now);
    }
    this.frame = requestAnimationFrame(this.tick);
  };

  private move(star: Star, boxes: Map<Shape, DOMRect>, now: number, pace: number) {
    const box = star.shape && boxes.get(star.shape);
    if (star.shape && box) {
      const point = star.shape.points[star.point];
      if (!point) { star.shape = null; return; }
      const unrest = star.shape.behaviour === 'restless' ? 5.5 : 0.5;
      const goalX = box.left + point.x + Math.sin(now / 420 + star.phase * 3) * unrest;
      const goalY = box.top + point.y + Math.cos(now / 510 + star.phase * 5) * unrest;
      star.vx += (goalX - star.x) * 0.052 * pace;
      star.vy += (goalY - star.y) * 0.052 * pace;
      const drag = 0.76 ** pace;
      star.vx *= drag;
      star.vy *= drag;
    } else if (star.fallsUntil > now) {
      star.vy += 0.34 * pace;
      star.vx *= 0.985 ** pace;
    } else {
      if (star.fallsUntil) { Object.assign(star, this.newStar(), { y: -10 }); return; }
      const drag = 0.94 ** pace;
      star.vx *= drag;
      star.vy *= drag;
      star.homeX -= (0.05 + star.depth * 0.3) * pace;
      if (star.homeX < -12) { star.homeX = this.width + 10; star.homeY = Math.random() * this.height; star.x = star.homeX; star.y = star.homeY; }
      if (!this.isSwirling) {
        star.vx += (star.homeX - star.x) * 0.0011 * pace;
        star.vy += (star.homeY - star.y) * 0.0011 * pace;
      }
      if (this.isSwirling) {
        const toCentreX = this.width / 2 - star.x;
        const toCentreY = this.height / 2 - star.y;
        const far = Math.max(60, Math.hypot(toCentreX, toCentreY));
        star.vx += ((-toCentreY / far) * 0.62 + (toCentreX / far) * 0.16) * pace;
        star.vy += ((toCentreX / far) * 0.62 + (toCentreY / far) * 0.16) * pace;
        star.glow = Math.max(star.glow, 0.45);
      }
      star.glow *= 0.975 ** pace;
      if (star.glow < 0.05 && star.tone !== 'white' && star.tone !== 'sky') star.tone = 'white';
    }

    const awayX = star.x - this.cursor.x;
    const awayY = star.y - this.cursor.y;
    const distance = Math.hypot(awayX, awayY);
    if (distance < CURSOR_REACH && distance > 0.1) {
      const push = (1 - distance / CURSOR_REACH) * 3.2 * pace;
      star.vx += (awayX / distance) * push;
      star.vy += (awayY / distance) * push;
    }

    star.x += star.vx * pace;
    star.y += star.vy * pace;
  }

  private draw(pen: CanvasRenderingContext2D, star: Star, now: number) {
    const twinkle = 0.72 + Math.sin(now / 700 + star.phase) * 0.28;
    let size = star.size;
    // Free stars stay faint, because people read text on top of them.
    let strength = (0.08 + star.depth * 0.4) * twinkle + star.glow * 0.5;
    if (star.shape) {
      const isEdge = star.shape.points[star.point]?.isEdge;
      size = Math.min(9, Math.max(3, star.shape.gap * (isEdge ? 1.05 : 1.2))) * (0.85 + star.depth * 0.35);
      strength = isEdge ? 1 : 0.72 * twinkle + 0.28;
    } else if (star.fallsUntil > now) {
      strength = Math.min(1, (star.fallsUntil - now) / 700);
      size = 4.5;
    }
    pen.globalAlpha = Math.min(1, strength);
    const length = Math.min(5, 1 + Math.hypot(star.vx, star.vy) * 0.11);
    const sprite = this.sprites.get(star.tone)!;
    if (length > 1.5) {
      const angle = Math.atan2(star.vy, star.vx);
      pen.save();
      pen.translate(star.x, star.y);
      pen.rotate(angle);
      pen.drawImage(sprite, -size * length, -size / 2, size * length * 1.5, size);
      pen.restore();
    } else pen.drawImage(sprite, star.x - size, star.y - size, size * 2, size * 2);
  }

  /** On a slow computer, fewer stars and a smooth page are better than all of them. */
  private keepUp(elapsed: number) {
    this.slowFrames = elapsed > 27 && elapsed < 400 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 2);
    if (this.slowFrames < 24 || this.stars.length <= FEWEST_STARS) return;
    this.slowFrames = 0;
    this.stars.length = Math.max(FEWEST_STARS, Math.round(this.stars.length * 0.75));
    for (const shape of this.shapes) this.measure(shape);
  }
}

function glowSprite(colour: string): HTMLCanvasElement {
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
