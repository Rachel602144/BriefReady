import { type Colour, COLOUR_KEYS, MOST_SHEETS, NUMBERS_EACH, type Palette, RINGS, SeaPainter } from './seaPainter';

/**
 * A night sea with one glowing sheet of paper for every project a message could still mean.
 * An answer sinks the sheets that no longer fit. When one is left, the sun comes up.
 * It is only a picture of the number on the page. Without it, the page works and reads the same.
 */

const PALETTES: Record<string, Palette> = {
  calm: { zenith: [0.006, 0.008, 0.03], mid: [0.018, 0.034, 0.12], horizon: [0.1, 0.2, 0.52], sun: [0.5, 0.68, 1], deep: [0.004, 0.01, 0.035], sunHeight: 0.05 },
  danger: { zenith: [0.014, 0.004, 0.014], mid: [0.07, 0.014, 0.036], horizon: [0.68, 0.14, 0.09], sun: [1, 0.42, 0.22], deep: [0.018, 0.004, 0.012], sunHeight: 0.03 },
  warn: { zenith: [0.01, 0.007, 0.026], mid: [0.07, 0.034, 0.1], horizon: [0.72, 0.34, 0.1], sun: [1, 0.68, 0.32], deep: [0.012, 0.007, 0.02], sunHeight: 0.045 },
  safe: { zenith: [0.006, 0.05, 0.07], mid: [0.03, 0.2, 0.2], horizon: [0.95, 0.62, 0.26], sun: [1, 0.84, 0.5], deep: [0.004, 0.045, 0.05], sunHeight: 0.056 },
};
const CAMERA_Z = 3;
const LENS = 0.5;
const PAPER_HEIGHT = 1.36;

/** Under water, these sheets drift down in the distance. They are never part of a count that is shown on the water. */
const DRIFTING_FROM = 44;
const DRIFTING_TO = 72;
/** Added to a sheet's own number to tell the graphics card that it is under water. */
const SUNK = 1;

interface Sheet { x: number; y: number; z: number; size: number; turn: number; lean: number; light: number; seed: number; speed: number; isUp: boolean; isSunk: boolean }
interface Ring { x: number; z: number; age: number }

const mix = (from: number, to: number, share: number) => from + (to - from) * share;
/** The same share of the way per second, whatever the frame rate. */
const ease = (rate: number, seconds: number) => 1 - Math.exp(-rate * seconds);
const moodNow = () => document.documentElement.dataset.mood ?? 'calm';

class Sea {
  private painter: SeaPainter | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private stopListening: (() => void) | null = null;
  private readonly numbers = new Float32Array(MOST_SHEETS * NUMBERS_EACH);
  private readonly ringNumbers = new Float32Array(RINGS * 4);
  private readonly sheets: Sheet[] = Array.from({ length: MOST_SHEETS }, (_, index) => ({ x: 0, y: -2, z: -9, size: 1, turn: 0, lean: 0, light: 0, seed: ((index * 0.61803) % 1) + 0.001, speed: 0, isUp: false, isSunk: false }));
  private rings: Ring[] = [];
  private palette: Palette = { ...PALETTES.calm! };
  private count: number | null = null;
  private isFlying = false;
  private isShown = false;
  private landsAt = 0;
  private travel = 0;
  private pace = 0;
  private horizon = -1.5;
  private side = 0;
  private light = 0;
  private agreed = 0;
  private lookX = 0;
  private lookY = 2.9;
  private pointerX = 0;
  private under = 0;
  private underGoal = 0;
  private isSurfacing = false;
  private depth = 0;
  private depthGoal = 0;
  private looksUpFrom = 0;
  /** The finished brief on the page. The horizon follows its top edge. */
  private page: HTMLElement | null = null;
  private readonly words = new Set<HTMLElement>();

  /** True once the graphics card is ready. Until then, and wherever it never is, the stars are drawn the simple way. */
  get isRunning() { return this.painter?.state === 'ready'; }

  start(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.painter = SeaPainter.create(canvas);
    if (!this.painter) return;
    const onResize = () => { if (this.isRunning) this.painter!.resize(); };
    const onMove = (event: PointerEvent) => { if (event.pointerType === 'mouse') this.pointerX = (event.clientX / innerWidth) * 2 - 1; };
    const onLost = (event: Event) => { event.preventDefault(); this.giveUp(); };
    addEventListener('resize', onResize);
    addEventListener('pointermove', onMove, { passive: true });
    canvas.addEventListener('webglcontextlost', onLost);
    this.stopListening = () => {
      removeEventListener('resize', onResize);
      removeEventListener('pointermove', onMove);
      canvas.removeEventListener('webglcontextlost', onLost);
    };
  }

  stop() {
    this.stopListening?.();
    this.giveUp();
  }

  /** Lets the plain sky, which is always there behind the sea, take over. */
  private giveUp() {
    this.painter = null;
    this.isShown = false;
    delete document.documentElement.dataset.sea;
  }

  /** Called every frame, also before there is anything to draw, so the sea is ready when the first page breaks. */
  prepare() {
    this.painter?.prepare();
  }

  /** The height of the horizon on the screen, in pixels. */
  get waterline() { return this.isRunning && this.under < 0.5 ? ((1 - this.horizon) / 2) * innerHeight : Infinity; }

  /** How many sheets stand on the water. Null means this page has no number to show, only the sea. */
  show(count: number | null) { this.count = count === null ? null : Math.min(count, MOST_SHEETS); }

  /** While the AI reads, the camera flies low over the water between the sheets. */
  fly(isOn: boolean) { this.isFlying = isOn; }

  /**
   * Takes the camera under water. `share` is how much of the screen the water covers, from the bottom up.
   * `depth` is how far down it is, and only changes the light. Both go from 0 to 1.
   */
  dive(share: number, depth: number) {
    this.underGoal = share;
    this.depthGoal = depth;
  }

  /** How far down the page the camera starts to look up into the stars. On the first page that is the very top. */
  lookUpFrom(scroll: number) { this.looksUpFrom = scroll; }

  /** Words the sun must stay below, so nobody has to read against the light. Returns a function that ends it. */
  keepClear(words: HTMLElement): () => void {
    this.words.add(words);
    return () => { this.words.delete(words); };
  }

  /** Stands a sheet of the page in the water, with the sun behind its top edge. Null gives the view back. */
  present(page: HTMLElement | null) { this.page = page; }

  /** Where the 81 sheets will stand on the screen, for the pieces of the broken page to land on. */
  landing(): { x: number; y: number; width: number; height: number }[] | null {
    if (!this.isRunning) return null;
    const { shift, lens } = this.view();
    [this.side, this.horizon] = shift;
    this.lookY = this.cameraHeight(MOST_SHEETS);
    return this.sheets.map((_, index) => {
      const spot = this.spot(index, MOST_SHEETS);
      const away = CAMERA_Z - spot.z;
      const middle = (spot.size * PAPER_HEIGHT) / 2 - 0.05 - this.lookY;
      return {
        x: (((spot.x - this.lookX) / away / lens[0] + shift[0] + 1) / 2) * innerWidth,
        y: ((1 - (middle / away / lens[1] + shift[1])) / 2) * innerHeight,
        width: ((spot.size * Math.cos(spot.turn)) / away / lens[0]) * (innerWidth / 2),
        height: ((spot.size * PAPER_HEIGHT) / away / lens[1]) * (innerHeight / 2),
      };
    });
  }

  /** Keeps the water empty until the pieces have landed. Then all sheets light up at once. */
  landAfter(milliseconds: number) { this.landsAt = performance.now() + milliseconds; }

  /** Draws one frame, with the stars on top. */
  frame(now: number, elapsed: number, stars: Float32Array, starCount: number, tones: Float32Array) {
    const { painter, canvas } = this;
    if (!painter || !canvas || painter.state === 'preparing') return;
    // Too much for this graphics card. The plain sky behind it takes over.
    if (painter.state === 'failed') { this.giveUp(); return; }
    if (!this.isShown) { this.isShown = true; document.documentElement.dataset.sea = 'on'; }
    this.move(Math.min(elapsed, 60) / 1000, now);
    const isBelow = this.under === 1;
    const shown = this.sheets.filter((sheet) => sheet.light > 0.01 && (sheet.isSunk || !isBelow)).sort((first, second) => first.z - second.z);
    shown.forEach((sheet, index) => this.numbers.set([sheet.x, sheet.y, sheet.z, sheet.size, sheet.turn, sheet.lean, sheet.light, sheet.seed + (sheet.isSunk ? SUNK : 0)], index * NUMBERS_EACH));
    this.ringNumbers.fill(0);
    this.rings.forEach((ring, index) => this.ringNumbers.set([ring.x, ring.z, ring.age, Math.exp(-ring.age * 1.1)], index * 4));
    painter.paint({
      time: (now / 1000) % 3600, travel: this.travel, light: this.light, agreed: this.agreed, under: this.under, depth: this.depth,
      // Text stands on the left on wide screens and everywhere on a phone, so the picture steps back there.
      scrim: innerWidth < innerHeight ? 0.6 : 0.42,
      shift: [this.side, this.horizon], lens: this.view().lens, camera: [this.lookX, this.lookY, CAMERA_Z], palette: this.palette,
      sheets: this.numbers, sheetCount: shown.length, rings: this.ringNumbers, stars, starCount, tones,
    });
    painter.keepUp(elapsed);
  }

  /** High above the crowd at first, then lower and closer as fewer sheets are left. */
  private cameraHeight(count: number) { return this.isFlying ? 1.5 : count > 27 ? 3 : count > 9 ? 2.5 : count > 3 ? 1.95 : count > 1 ? 1.55 : 1.24; }

  private spot(index: number, count: number) {
    const isNarrow = innerWidth < innerHeight;
    const columns = count > 27 ? 9 : count > 9 ? 7 : count > 3 ? 3 : count;
    const row = Math.floor(index / columns);
    const column = index % columns;
    const inRow = Math.min(columns, count - row * columns);
    const gapX = (count > 27 ? 1.18 : count > 9 ? 1.35 : count > 3 ? 1.5 : 1.6) * (isNarrow ? 0.5 : 1) * (1 + row * 0.09);
    const { seed } = this.sheets[index]!;
    const wobble = count > 9 ? 0.3 : 0.12;
    return {
      x: (column - (inRow - 1) / 2) * gapX + (row % 2 ? 0.3 * gapX : 0) + (seed - 0.5) * wobble,
      z: (count > 27 ? -4 : count > 9 ? -3.9 : count > 3 ? -2.9 : count > 1 ? -2.4 : -1.35) - row * (count > 27 ? 1.75 : 2.2) - ((seed * 7) % 1) * wobble * 2,
      size: (count === 1 ? 1 : count > 27 ? 0.86 : 0.95) * (isNarrow ? 0.62 : 1),
      turn: count === 1 ? -0.2 : (((seed * 13) % 1) - 0.5) * 0.9,
      lean: -0.05 - ((seed * 5) % 1) * 0.12,
    };
  }

  /** Where the horizon is, and how wide the camera sees. Scrolling down makes the camera look up, away from the water and into the stars. */
  private view(): { shift: [number, number]; lens: [number, number] } {
    const wide = innerWidth / innerHeight;
    const isNarrow = wide < 1;
    const reach = LENS * Math.max(wide, 0.62);
    const isSceneOnly = this.count === null && !this.isFlying;
    // In a low window the number and its line need more of the sky.
    const level = isSceneOnly ? (isNarrow ? -0.78 : -0.66) : isNarrow ? -0.42 : (this.count === 1 ? -0.31 : -0.24) - (innerHeight < 760 ? 0.15 : 0);
    const up = Math.min(1, Math.max(0, scrollY - this.looksUpFrom) / (innerHeight * 0.8));
    if (this.page) {
      const edge = this.page.getBoundingClientRect().top + innerHeight * 0.045;
      return { shift: [isNarrow ? 0.42 : 0.36, Math.min(1.25, Math.max(-0.7, 1 - (2 * edge) / innerHeight))], lens: [reach, reach / wide] };
    }
    // The brief is ready: the sun comes up again under the last question.
    if (up > 0.6 && this.count === 1 && moodNow() === 'safe') return { shift: [isNarrow ? 0 : -0.52, isNarrow ? -1.1 : this.belowTheWords(-0.5)], lens: [reach, reach / wide] };
    return { shift: [isNarrow || isSceneOnly ? 0 : 0.36, level - up * 1.08], lens: [reach, reach / wide] };
  }

  /** The horizon for a wide screen, or a lower one when words are in the way of the sun and the top of the last sheet. */
  private belowTheWords(level: number) {
    const lowest = Math.max(0, ...[...this.words].map((words) => words.getBoundingClientRect().bottom).filter((bottom) => bottom < innerHeight));
    return Math.max(-0.92, Math.min(level, 1 - 2 * (lowest / innerHeight + 0.115)));
  }

  private move(seconds: number, now: number) {
    const mood = PALETTES[moodNow()] ?? PALETTES.calm!;
    const share = ease(1.5, seconds);
    for (const key of COLOUR_KEYS) this.palette[key] = this.palette[key].map((value, index) => mix(value, mood[key][index]!, share)) as Colour;
    // Pages that are for reading get a darker sea, with the sun already down.
    const isQuiet = this.count === null && !this.isFlying;
    this.palette.sunHeight = mix(this.palette.sunHeight, isQuiet ? -0.09 : mood.sunHeight, ease(0.9, seconds));

    const { shift } = this.view();
    // Once the horizon is behind the brief, it stays there while somebody scrolls.
    this.horizon = mix(this.horizon, shift[1], ease(this.page && Math.abs(shift[1] - this.horizon) < 0.4 ? 14 : 3.2, seconds));
    this.side = mix(this.side, shift[0], ease(2.4, seconds));
    this.light = mix(this.light, isQuiet ? 0.6 : 1, ease(1.6, seconds));
    this.lookX = mix(this.lookX, this.pointerX * 0.28 + Math.sin(now / 5200) * 0.1, ease(2, seconds));
    this.lookY = mix(this.lookY, this.cameraHeight(this.count ?? 27), ease(1.1, seconds));
    this.pace = mix(this.pace, this.isFlying ? 9 : 0.16, ease(this.isFlying ? 1.8 : 2.6, seconds));
    this.travel = (this.travel + this.pace * seconds) % 4096;

    // The water follows the page exactly while somebody scrolls. A jump, like coming up for air, takes a moment.
    const gap = Math.abs(this.underGoal - this.under);
    this.isSurfacing = gap > 0.3 || (this.isSurfacing && gap > 0.004);
    this.under = this.isSurfacing ? mix(this.under, this.underGoal, ease(2.4, seconds)) : this.underGoal;
    this.depth = mix(this.depth, this.depthGoal, ease(1.6, seconds));

    const count = now < this.landsAt ? 0 : (this.count ?? 0);
    const hasJustLanded = this.landsAt > 0 && now >= this.landsAt;
    if (hasJustLanded) this.landsAt = 0;
    this.agreed = mix(this.agreed, count === 1 && this.sheets[0]!.light > 0.7 ? 1 : 0, ease(5, seconds));
    this.sheets.forEach((sheet, index) => {
      if (this.under > 0 && index >= DRIFTING_FROM && index < DRIFTING_TO) this.drift(sheet, index, seconds);
      else if (sheet.isSunk) Object.assign(sheet, { isSunk: false, isUp: false, light: 0 });
      else if (this.isFlying) this.streamPast(sheet, seconds);
      else if (this.page && count === 1 && index === 0) this.handOver(sheet, seconds);
      else if (index < count) this.stand(sheet, index, count, hasJustLanded, now, seconds);
      else this.sink(sheet, seconds);
    });
    for (const ring of this.rings) ring.age += seconds;
    this.rings = this.rings.filter((ring) => ring.age < 4);
  }

  private stand(sheet: Sheet, index: number, count: number, hasJustLanded: boolean, now: number, seconds: number) {
    const spot = this.spot(index, count);
    if (!sheet.isUp) Object.assign(sheet, spot, { isUp: true, y: hasJustLanded ? 0 : -1.7 - index * 0.02, light: hasJustLanded ? 1.7 : 0 });
    const glide = ease(2.3 + sheet.seed, seconds);
    sheet.x = mix(sheet.x, spot.x, glide);
    sheet.z = mix(sheet.z, spot.z, glide);
    sheet.size = mix(sheet.size, spot.size, glide);
    sheet.turn = mix(sheet.turn, spot.turn, glide);
    sheet.lean = mix(sheet.lean, spot.lean, glide);
    sheet.y = mix(sheet.y, -0.05 + Math.sin(now / 1100 + sheet.seed * 40) * 0.035 + (count === 1 ? 0.16 : 0), ease(2.6, seconds));
    sheet.light = mix(sheet.light, count === 1 ? 1.25 : 0.82 + Math.sin(now / 900 + sheet.seed * 60) * 0.1, ease(1.9, seconds));
    sheet.speed = 0;
  }

  /** The last sheet has become the brief on the page. It leaves without sinking. */
  private handOver(sheet: Sheet, seconds: number) {
    sheet.light = Math.max(0, sheet.light - seconds * 3);
    if (sheet.light === 0) sheet.isUp = false;
  }

  private sink(sheet: Sheet, seconds: number) {
    if (sheet.isUp) {
      sheet.isUp = false;
      sheet.speed = 0.1 + sheet.seed * 0.5;
      if (sheet.z > -12) this.rings = [{ x: sheet.x, z: sheet.z, age: 0 }, ...this.rings].slice(0, RINGS);
    }
    if (sheet.light < 0.01) return;
    sheet.speed += seconds * 1.5;
    sheet.y -= sheet.speed * seconds;
    sheet.lean -= seconds * (0.35 + sheet.seed * 0.5);
    sheet.light = Math.max(0, sheet.light - seconds * 0.62);
  }

  /** Under water: the projects that did not fit, on their way down. Those that leave at the bottom come back at the top. */
  private drift(sheet: Sheet, index: number, seconds: number) {
    const z = -3.5 - ((index - DRIFTING_FROM) / (DRIFTING_TO - DRIFTING_FROM)) * 15;
    const reach = (CAMERA_Z - z) * LENS * 1.25;
    if (!sheet.isSunk) {
      const [across, down] = [((sheet.seed * 17) % 1) * 2 - 1, ((sheet.seed * 11) % 1) * 2 - 1];
      Object.assign(sheet, { isSunk: true, isUp: false, light: 0, size: 0.9, z, x: across * reach * Math.max(1, innerWidth / innerHeight), y: this.lookY + down * reach, turn: sheet.seed * 6 });
    }
    sheet.y -= (0.16 + sheet.seed * 0.2) * seconds;
    sheet.x += Math.sin(sheet.y * 0.9 + sheet.seed * 20) * 0.12 * seconds;
    sheet.turn += (0.1 + sheet.seed * 0.22) * seconds;
    sheet.lean = Math.sin(sheet.y * 0.7 + sheet.seed * 9) * 0.8;
    if (sheet.y < this.lookY - reach - 1.5) sheet.y = this.lookY + reach + 0.4;
    sheet.light = mix(sheet.light, 0.75, ease(0.9, seconds));
  }

  /** Sheets stream past on both sides and start again at the horizon. */
  private streamPast(sheet: Sheet, seconds: number) {
    const lane = ((sheet.seed * 17) % 1) * 2 - 1;
    if (!sheet.isUp) Object.assign(sheet, { isUp: true, y: 0, size: 0.95, z: -4 - ((sheet.seed * 29) % 1) * 38 });
    sheet.x = Math.sign(lane) * (1.7 + Math.abs(lane) * 8);
    sheet.z += this.pace * 0.74 * seconds;
    if (sheet.z > 2.6) { sheet.z -= 42; sheet.light = 0; }
    sheet.light = mix(sheet.light, 0.9, ease(1.4, seconds));
    sheet.turn = mix(sheet.turn, -Math.sign(lane) * 0.5, ease(3, seconds));
    sheet.lean = mix(sheet.lean, -0.05, ease(3, seconds));
  }
}

export const sea = new Sea();
