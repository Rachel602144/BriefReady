import { FULL_SCREEN, HALO_LOOK, HALO_SHAPE, SEA, SHEET_LOOK, SHEET_SHAPE } from './seaShaders';

/**
 * A night sea with one glowing sheet of paper for every project a message could still mean.
 * An answer sinks the sheets that no longer fit. When one is left, the sun comes up.
 * It is only a picture of the number on the page. Without it, the page works and reads the same.
 */

const MOST_SHEETS = 81;
const RINGS = 6;
const SLOW_FRAME_MS = 24;
const SMALLEST_SCALE = 0.4;

type Colour = [number, number, number];
interface Palette { zenith: Colour; mid: Colour; horizon: Colour; sun: Colour; deep: Colour; sunHeight: number }
const PALETTES: Record<string, Palette> = {
  calm: { zenith: [0.006, 0.008, 0.03], mid: [0.018, 0.034, 0.12], horizon: [0.1, 0.2, 0.52], sun: [0.5, 0.68, 1], deep: [0.004, 0.01, 0.035], sunHeight: 0.1 },
  danger: { zenith: [0.014, 0.004, 0.014], mid: [0.07, 0.014, 0.036], horizon: [0.68, 0.14, 0.09], sun: [1, 0.42, 0.22], deep: [0.018, 0.004, 0.012], sunHeight: 0.03 },
  warn: { zenith: [0.01, 0.007, 0.026], mid: [0.07, 0.034, 0.1], horizon: [0.72, 0.34, 0.1], sun: [1, 0.68, 0.32], deep: [0.012, 0.007, 0.02], sunHeight: 0.045 },
  safe: { zenith: [0.006, 0.05, 0.07], mid: [0.03, 0.2, 0.2], horizon: [0.95, 0.62, 0.26], sun: [1, 0.84, 0.5], deep: [0.004, 0.045, 0.05], sunHeight: 0.068 },
};
const COLOUR_KEYS = ['zenith', 'mid', 'horizon', 'sun', 'deep'] as const;

interface Sheet { x: number; y: number; z: number; size: number; turn: number; lean: number; light: number; seed: number; speed: number; isUp: boolean }
interface Ring { x: number; z: number; age: number; strength: number }

const mix = (from: number, to: number, share: number) => from + (to - from) * share;
/** The same share of the way per second, whatever the frame rate. */
const ease = (rate: number, seconds: number) => 1 - Math.exp(-rate * seconds);

class Sea {
  isRunning = false;
  private canvas: HTMLCanvasElement | null = null;
  private gl: WebGL2RenderingContext | null = null;
  private programs: { sea: Program; sheet: Program; halo: Program } | null = null;
  private mirror: { frame: WebGLFramebuffer; picture: WebGLTexture; depth: WebGLRenderbuffer } | null = null;
  private buffer: WebGLBuffer | null = null;
  private readonly numbers = new Float32Array(MOST_SHEETS * 8);
  private readonly sheets: Sheet[] = Array.from({ length: MOST_SHEETS }, (_, index) => ({ x: 0, y: -2, z: -9, size: 1, turn: 0, lean: 0, light: 0, seed: ((index * 0.61803) % 1) + 0.001, speed: 0, isUp: false }));
  private rings: Ring[] = [];
  private palette: Palette = { ...PALETTES.calm! };
  private count: number | null = null;
  private isFlying = false;
  private waitsUntil = 0;
  private travel = 0;
  private pace = 0;
  private horizon = -1.5;
  private side = 0;
  private light = 0;
  private lookX = 0;
  private lookY = 2.9;
  private pointerX = 0;
  private scale = 0.9;
  private slow = 0;
  private frame = 0;
  private last = 0;
  private started = 0;
  private cleanUp: (() => void) | null = null;

  start(canvas: HTMLCanvasElement): boolean {
    // Drawing this without a graphics card would make the page slow, so then the browser says no and the plain sky stays.
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, failIfMajorPerformanceCaveat: true, powerPreference: 'high-performance' });
    if (!gl) return false;
    try {
      this.programs = { sea: program(gl, FULL_SCREEN, SEA), sheet: program(gl, SHEET_SHAPE, SHEET_LOOK), halo: program(gl, HALO_SHAPE, HALO_LOOK) };
    } catch {
      return false;
    }
    this.canvas = canvas;
    this.gl = gl;
    this.buffer = gl.createBuffer();
    gl.bindVertexArray(gl.createVertexArray());
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.numbers.byteLength, gl.DYNAMIC_DRAW);
    for (const place of [0, 1]) {
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, 4, gl.FLOAT, false, 32, place * 16);
      gl.vertexAttribDivisor(place, 1);
    }
    this.resize();
    const onResize = () => this.resize();
    const onMove = (event: PointerEvent) => { if (event.pointerType === 'mouse') this.pointerX = (event.clientX / innerWidth) * 2 - 1; };
    const onVisibility = () => { cancelAnimationFrame(this.frame); if (!document.hidden) { this.last = 0; this.frame = requestAnimationFrame(this.tick); } };
    const onLost = (event: Event) => { event.preventDefault(); this.stop(); canvas.style.opacity = '0'; };
    addEventListener('resize', onResize);
    addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    canvas.addEventListener('webglcontextlost', onLost);
    this.cleanUp = () => {
      removeEventListener('resize', onResize);
      removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onLost);
    };
    this.isRunning = true;
    this.started = performance.now();
    this.frame = requestAnimationFrame(this.tick);
    return true;
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.cleanUp?.();
    this.isRunning = false;
  }

  /** The height of the horizon on the screen, in pixels. */
  get waterline() { return this.isRunning ? ((1 - this.horizon) / 2) * innerHeight : Infinity; }

  /** How many sheets stand on the water. Null means this page has no number to show, only the sea. */
  show(count: number | null) { this.count = count === null ? null : Math.min(count, MOST_SHEETS); }

  /** While the AI reads, the camera flies low over the water between the sheets. */
  fly(isOn: boolean) { this.isFlying = isOn; }

  /** Where the 81 sheets will stand on the screen, for the pieces of the broken page to land on. */
  landing(): { x: number; y: number; width: number; height: number }[] | null {
    if (!this.isRunning) return null;
    const { shiftX, shiftY, lensX, lensY } = this.view(0);
    this.horizon = shiftY;
    this.side = shiftX;
    this.lookY = this.cameraHeight(MOST_SHEETS);
    return this.sheets.map((_, index) => {
      const spot = this.spot(index, MOST_SHEETS);
      const away = 3 - spot.z;
      const width = (spot.size / away / lensX) * (innerWidth / 2);
      const height = ((spot.size * 1.36) / away / lensY) * (innerHeight / 2);
      return { x: ((spot.x / away / lensX + shiftX + 1) / 2) * innerWidth, y: ((1 - ((spot.size * 0.66 - this.lookY) / away / lensY + shiftY)) / 2) * innerHeight, width, height };
    });
  }

  /** Keeps the water empty until the pieces have landed. Then all sheets light up at once. */
  landAfter(milliseconds: number) { this.waitsUntil = performance.now() + milliseconds; }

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

  private view(tilt: number) {
    const wide = innerWidth / innerHeight;
    const isNarrow = wide < 1;
    const lens = 0.5;
    const level = this.count === null && !this.isFlying ? (isNarrow ? -0.78 : -0.66) : isNarrow ? -0.42 : -0.24;
    return { shiftX: isNarrow || this.count === null ? 0 : 0.36, shiftY: level - tilt * 1.5, lensX: lens * Math.max(wide, 0.62), lensY: lens * Math.max(wide, 0.62) / wide };
  }

  private resize() {
    const { gl, canvas } = this;
    if (!gl || !canvas) return;
    const sharp = Math.min(devicePixelRatio || 1, 1.25) * this.scale;
    canvas.width = Math.max(2, Math.round(innerWidth * sharp));
    canvas.height = Math.max(2, Math.round(innerHeight * sharp));
    const width = Math.max(2, canvas.width >> 1);
    const height = Math.max(2, canvas.height >> 1);
    this.mirror ??= { frame: gl.createFramebuffer(), picture: gl.createTexture(), depth: gl.createRenderbuffer() };
    gl.bindTexture(gl.TEXTURE_2D, this.mirror.picture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, name, value);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.mirror.depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mirror.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.mirror.picture, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.mirror.depth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private tick = (now: number) => {
    if (!this.gl || !this.canvas || !this.isRunning) return;
    const elapsed = this.last ? now - this.last : 16;
    this.last = now;
    this.keepUp(elapsed);
    const isHidden = document.documentElement.dataset.plain === 'on';
    if (!isHidden) {
      this.move(Math.min(elapsed, 60) / 1000, now);
      // Once the camera looks up at the stars, there is no sea left to draw.
      const isInView = this.horizon > -1.45;
      this.canvas.style.visibility = isInView ? 'visible' : 'hidden';
      if (isInView) this.draw(now);
    }
    this.frame = requestAnimationFrame(this.tick);
  };

  private move(seconds: number, now: number) {
    const mood = PALETTES[document.documentElement.dataset.mood ?? 'calm'] ?? PALETTES.calm!;
    const share = ease(1.5, seconds);
    for (const key of COLOUR_KEYS) this.palette[key] = this.palette[key].map((value, index) => mix(value, mood[key][index]!, share)) as Colour;
    // Pages that are for reading get a darker sea, with the sun already down.
    const isQuiet = this.count === null && !this.isFlying;
    this.palette.sunHeight = mix(this.palette.sunHeight, isQuiet ? -0.09 : mood.sunHeight, ease(0.9, seconds));

    const view = this.view(Math.min(1, scrollY / (innerHeight * 0.8)));
    this.horizon = mix(this.horizon, view.shiftY, ease(3.2, seconds));
    this.side = mix(this.side, view.shiftX, ease(2.4, seconds));
    this.light = mix(this.light, isQuiet ? 0.6 : 1, ease(1.6, seconds));
    this.lookX = mix(this.lookX, this.pointerX * 0.28 + Math.sin(now / 5200) * 0.1, ease(2, seconds));
    this.lookY = mix(this.lookY, this.cameraHeight(this.count ?? 27), ease(1.1, seconds));
    this.pace = mix(this.pace, this.isFlying ? 9 : 0.16, ease(this.isFlying ? 1.8 : 2.6, seconds));
    this.travel += this.pace * seconds;

    const count = now < this.waitsUntil ? 0 : (this.count ?? 0);
    const hasJustLanded = this.waitsUntil > 0 && now >= this.waitsUntil;
    if (hasJustLanded) this.waitsUntil = 0;
    this.sheets.forEach((sheet, index) => {
      if (this.isFlying) {
        // Sheets stream past on both sides and start again at the horizon.
        const lane = ((sheet.seed * 17) % 1) * 2 - 1;
        sheet.x = Math.sign(lane) * (1.7 + Math.abs(lane) * 8);
        if (!sheet.isUp) { sheet.z = -4 - ((sheet.seed * 29) % 1) * 38; sheet.isUp = true; sheet.y = 0; }
        sheet.z += this.pace * 0.74 * seconds;
        if (sheet.z > 2.6) { sheet.z -= 42; sheet.light = 0; }
        sheet.light = mix(sheet.light, 0.9, ease(1.4, seconds));
        sheet.turn = mix(sheet.turn, -Math.sign(lane) * 0.5, ease(3, seconds));
        return;
      }
      const isUp = index < count;
      if (isUp) {
        const spot = this.spot(index, count);
        if (!sheet.isUp) { Object.assign(sheet, spot, { y: hasJustLanded ? 0 : -1.7 - index * 0.02, light: hasJustLanded ? 1.7 : 0 }); sheet.isUp = true; }
        const glide = ease(2.3 + sheet.seed, seconds);
        sheet.x = mix(sheet.x, spot.x, glide);
        sheet.z = mix(sheet.z, spot.z, glide);
        sheet.size = mix(sheet.size, spot.size, glide);
        sheet.turn = mix(sheet.turn, spot.turn, glide);
        sheet.lean = mix(sheet.lean, spot.lean, glide);
        sheet.y = mix(sheet.y, -0.05 + Math.sin(now / 1100 + sheet.seed * 40) * 0.035 + (count === 1 ? 0.16 : 0), ease(2.6, seconds));
        sheet.light = mix(sheet.light, count === 1 ? 1.25 : 0.82 + Math.sin(now / 900 + sheet.seed * 60) * 0.1, ease(1.9, seconds));
        sheet.speed = 0;
      } else {
        if (sheet.isUp) {
          sheet.isUp = false;
          sheet.speed = 0.1 + sheet.seed * 0.5;
          if (sheet.z > -12) this.rings = [{ x: sheet.x, z: sheet.z, age: 0, strength: 1 }, ...this.rings].slice(0, RINGS);
        }
        if (sheet.light < 0.01) return;
        sheet.speed += seconds * 1.5;
        sheet.y -= sheet.speed * seconds;
        sheet.lean -= seconds * (0.35 + sheet.seed * 0.5);
        sheet.light = Math.max(0, sheet.light - seconds * 0.62);
      }
    });
    for (const ring of this.rings) ring.age += seconds;
    this.rings = this.rings.filter((ring) => ring.age < 4);
  }

  private draw(now: number) {
    const { gl, canvas, programs, mirror } = this;
    if (!gl || !canvas || !programs || !mirror) return;
    const { lensX, lensY } = this.view(0);
    const camera: Colour = [this.lookX, this.lookY, 3];
    const time = (now - this.started) / 1000 + 20;
    const shown = this.sheets.filter((sheet) => sheet.light > 0.01);
    shown.sort((first, second) => first.z - second.z);
    shown.forEach((sheet, index) => this.numbers.set([sheet.x, sheet.y, sheet.z, sheet.size, sheet.turn, sheet.lean, sheet.light, sheet.seed], index * 8));
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.numbers);

    const use = (one: Program, isMirrored: boolean) => {
      gl.useProgram(one.id);
      gl.uniform2f(one.at('uShift'), this.side, this.horizon);
      gl.uniform2f(one.at('uLens'), lensX, lensY);
      gl.uniform3f(one.at('uCamera'), ...camera);
      gl.uniform1f(one.at('uTime'), time);
      gl.uniform1f(one.at('uMirrored'), isMirrored ? -1 : 1);
      gl.uniform1f(one.at('uIsPicture'), isMirrored ? 1 : 0);
      gl.uniform1f(one.at('uLight'), this.light);
      for (const key of COLOUR_KEYS) gl.uniform3f(one.at(`u${key[0]!.toUpperCase()}${key.slice(1)}`), ...this.palette[key]);
    };
    const drawSheets = (isMirrored: boolean) => {
      if (shown.length === 0) return;
      gl.enable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.blendFunc(gl.ONE, gl.ONE);
      use(programs.halo, isMirrored);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, shown.length);
      gl.enable(gl.DEPTH_TEST);
      if (isMirrored) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      use(programs.sheet, isMirrored);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 216, shown.length);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
    };

    gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.frame);
    gl.viewport(0, 0, Math.max(2, canvas.width >> 1), Math.max(2, canvas.height >> 1));
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawSheets(true);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    use(programs.sea, false);
    gl.uniform2f(programs.sea.at('uSize'), canvas.width, canvas.height);
    gl.uniform1f(programs.sea.at('uTravel'), this.travel);
    gl.uniform1f(programs.sea.at('uSunHeight'), this.palette.sunHeight);
    // Text stands on the left on wide screens and everywhere on a phone, so the picture steps back there.
    gl.uniform1f(programs.sea.at('uScrim'), innerWidth < innerHeight ? 0.6 : 0.42);
    const rings = new Float32Array(RINGS * 4);
    this.rings.forEach((ring, index) => rings.set([ring.x, ring.z, ring.age, ring.strength * Math.exp(-ring.age * 1.1)], index * 4));
    gl.uniform4fv(programs.sea.at('uRings'), rings);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, mirror.picture);
    gl.uniform1i(programs.sea.at('uMirror'), 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    drawSheets(false);
  }

  /** A slow graphics card gets a less sharp sea. If even that is too much, the plain sky takes over. */
  private keepUp(elapsed: number) {
    this.slow = elapsed > SLOW_FRAME_MS && elapsed < 400 ? this.slow + 1 : Math.max(0, this.slow - 1);
    if (this.slow < 20) return;
    this.slow = 0;
    if (this.scale > SMALLEST_SCALE) { this.scale *= 0.78; this.resize(); }
    else if (elapsed > 60 && this.canvas) { this.canvas.style.opacity = '0'; this.stop(); }
  }
}

interface Program { id: WebGLProgram; at: (name: string) => WebGLUniformLocation | null }
function program(gl: WebGL2RenderingContext, shape: string, look: string): Program {
  const id = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, shape], [gl.FRAGMENT_SHADER, look]] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(id, shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'The sea could not be prepared');
  }
  gl.linkProgram(id);
  if (!gl.getProgramParameter(id, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(id) ?? 'The sea could not be prepared');
  const places = new Map<string, WebGLUniformLocation | null>();
  return { id, at: (name) => { if (!places.has(name)) places.set(name, gl.getUniformLocation(id, name)); return places.get(name) ?? null; } };
}

export const sea = new Sea();
