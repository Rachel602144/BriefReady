import { COPY, FULL_SCREEN, HALO_LOOK, HALO_SHAPE, SEA, SHEET_LOOK, SHEET_SHAPE, STAR_LOOK, STAR_SHAPE } from './seaShaders';

/** Everything that talks to the graphics card. It knows how to draw, not what the picture means. */

export type Colour = [number, number, number];
export interface Palette { zenith: Colour; mid: Colour; horizon: Colour; sun: Colour; deep: Colour; sunHeight: number }
export const COLOUR_KEYS = ['zenith', 'mid', 'horizon', 'sun', 'deep'] as const;
export const MOST_SHEETS = 81;
export const MOST_STARS = 4200;
export const RINGS = 6;
/** Sheets and stars are both described by eight numbers each. */
export const NUMBERS_EACH = 8;

export interface Scene {
  time: number; travel: number; light: number; scrim: number; agreed: number;
  /** How much of the screen is under water, from the bottom up, and how deep the camera is. Both go from 0 to 1. */
  under: number; depth: number;
  shift: [number, number]; lens: [number, number]; camera: Colour; palette: Palette;
  sheets: Float32Array; sheetCount: number; rings: Float32Array;
  stars: Float32Array; starCount: number; tones: Float32Array;
}

const MOST_PIXELS_PER_POINT = 1.5;
const SHARPEST_WATER = 0.85;
const SOFTEST_WATER = 0.35;
const TOO_EXPENSIVE_MS = 6.5;
const CHEAP_MS = 2.4;
const HOPELESS_MS = 13;
const SLOW_FRAME_MS = 24;

interface Program { id: WebGLProgram; at: (name: string) => WebGLUniformLocation | null }
interface Target { frame: WebGLFramebuffer; picture: WebGLTexture; depth: WebGLRenderbuffer | null; width: number; height: number }
interface Clock { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }

const middleOf = (values: number[]) => [...values].sort((first, second) => first - second)[values.length >> 1]!;

export class SeaPainter {
  state: 'preparing' | 'ready' | 'failed' = 'preparing';
  private readonly programs: { sea: Program; copy: Program; sheet: Program; halo: Program; star: Program };
  private readonly nothing: WebGLVertexArrayObject;
  private readonly sheetShape: { array: WebGLVertexArrayObject; buffer: WebGLBuffer };
  private readonly starShape: { array: WebGLVertexArrayObject; buffer: WebGLBuffer };
  private readonly mirror: Target;
  private readonly water: Target;
  private readonly parallel: { COMPLETION_STATUS_KHR: number } | null;
  private readonly clock: Clock | null;

  private sharpness = 0.7;
  private frames = 0;
  private question: WebGLQuery | null = null;
  private costs: number[] = [];
  private raises = 0;
  private trial: { before: number; sharpness: number } | null = null;
  private hasSettled = false;

  static create(canvas: HTMLCanvasElement): SeaPainter | null {
    // Drawing this without a graphics card would make the page slow. The browser says no then, and the plain sky stays.
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, failIfMajorPerformanceCaveat: true, powerPreference: 'high-performance' });
    return gl ? new SeaPainter(canvas, gl) : null;
  }

  private constructor(private readonly canvas: HTMLCanvasElement, private readonly gl: WebGL2RenderingContext) {
    this.parallel = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null;
    this.clock = gl.getExtension('EXT_disjoint_timer_query_webgl2') as Clock | null;
    this.programs = {
      sea: this.program(FULL_SCREEN, SEA), copy: this.program(FULL_SCREEN, COPY), sheet: this.program(SHEET_SHAPE, SHEET_LOOK),
      halo: this.program(HALO_SHAPE, HALO_LOOK), star: this.program(STAR_SHAPE, STAR_LOOK),
    };
    this.nothing = gl.createVertexArray();
    this.sheetShape = this.instances(MOST_SHEETS);
    this.starShape = this.instances(MOST_STARS);
    this.mirror = this.target(true);
    this.water = this.target(false);
  }

  /** Preparing the drawing programs takes a moment. The page must not stand still for it, so this is asked once per frame. */
  prepare(): SeaPainter['state'] {
    const { gl, parallel } = this;
    if (this.state !== 'preparing') return this.state;
    const programs = Object.values(this.programs);
    if (parallel && !programs.every(({ id }) => gl.getProgramParameter(id, parallel.COMPLETION_STATUS_KHR))) return this.state;
    this.state = programs.every(({ id }) => gl.getProgramParameter(id, gl.LINK_STATUS)) ? 'ready' : 'failed';
    if (this.state === 'ready') this.resize();
    return this.state;
  }

  resize() {
    const { gl, canvas } = this;
    const ratio = Math.min(devicePixelRatio || 1, MOST_PIXELS_PER_POINT);
    canvas.width = Math.max(2, Math.round(innerWidth * ratio));
    canvas.height = Math.max(2, Math.round(innerHeight * ratio));
    this.shape(this.mirror, 0.5);
    this.shape(this.water, this.sharpness);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  paint(scene: Scene) {
    const { gl, canvas, programs, mirror, water } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sheetShape.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, scene.sheets, 0, scene.sheetCount * NUMBERS_EACH);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.starShape.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, scene.stars, 0, scene.starCount * NUMBERS_EACH);

    // 1. The sheets upside down, for the reflection.
    gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.frame);
    gl.viewport(0, 0, mirror.width, mirror.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (scene.under < 1) this.sheets(scene, true);

    // 2. Sky and water. Only this step is expensive, so only this step gets less sharp on a slow graphics card.
    gl.bindFramebuffer(gl.FRAMEBUFFER, water.frame);
    gl.viewport(0, 0, water.width, water.height);
    gl.bindVertexArray(this.nothing);
    this.use(programs.sea, scene, false);
    gl.uniform2f(programs.sea.at('uSize'), water.width, water.height);
    gl.uniform4fv(programs.sea.at('uRings'), scene.rings);
    this.picture(programs.sea.at('uMirror'), mirror);
    this.timed(() => gl.drawArrays(gl.TRIANGLES, 0, 3));

    // 3. All of it on the screen, with the sheets and the stars in full sharpness.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.use(programs.copy, scene, false);
    this.picture(programs.copy.at('uPicture'), water);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.sheets(scene, false);

    gl.useProgram(programs.star.id);
    gl.uniform2f(programs.star.at('uScreen'), innerWidth, innerHeight);
    gl.uniform3fv(programs.star.at('uTones'), scene.tones);
    gl.bindVertexArray(this.starShape.array);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, scene.starCount);
    gl.disable(gl.BLEND);
  }

  /** Keeps the page fast. It measures what the water really costs, and changes nothing else. */
  keepUp(elapsed: number) {
    const { gl, clock } = this;
    this.frames += 1;
    if (clock) {
      if (this.question && gl.getQueryParameter(this.question, gl.QUERY_RESULT_AVAILABLE)) {
        if (!gl.getParameter(clock.GPU_DISJOINT_EXT)) this.costs.push((gl.getQueryParameter(this.question, gl.QUERY_RESULT) as number) / 1e6);
        gl.deleteQuery(this.question);
        this.question = null;
      }
      if (this.costs.length < 6) return;
      const cost = middleOf(this.costs);
      this.costs = [];
      if (cost > HOPELESS_MS && this.sharpness <= SOFTEST_WATER) this.state = 'failed';
      else if (cost > TOO_EXPENSIVE_MS && this.sharpness > SOFTEST_WATER) this.sharpen(Math.max(SOFTEST_WATER, this.sharpness * Math.max(0.6, Math.sqrt((TOO_EXPENSIVE_MS * 0.8) / cost))));
      else if (cost < CHEAP_MS && this.sharpness < SHARPEST_WATER && this.raises < 4) { this.raises += 1; this.sharpen(Math.min(SHARPEST_WATER, this.sharpness * 1.15)); }
      return;
    }
    // No clock on this graphics card. Try softer water when the page is slow, and keep it only if that helped.
    // A page can also be slow because the window is covered or the computer is busy, and then blurring the sea is no use.
    if (this.hasSettled || elapsed > 400 || !document.hasFocus()) return;
    this.costs.push(elapsed);
    if (this.costs.length < 45) return;
    const pace = middleOf(this.costs);
    this.costs = [];
    if (this.trial) {
      if (pace > this.trial.before * 0.85) { this.hasSettled = true; this.sharpen(this.trial.sharpness); }
      this.trial = null;
    } else if (pace > SLOW_FRAME_MS && this.sharpness > SOFTEST_WATER) {
      this.trial = { before: pace, sharpness: this.sharpness };
      this.sharpen(Math.max(SOFTEST_WATER, this.sharpness * 0.7));
    }
  }

  private sharpen(sharpness: number) {
    this.sharpness = sharpness;
    this.shape(this.water, sharpness);
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
  }

  private timed(draw: () => void) {
    const { gl, clock } = this;
    if (!clock || this.question || this.frames % 5) return draw();
    this.question = gl.createQuery();
    gl.beginQuery(clock.TIME_ELAPSED_EXT, this.question);
    draw();
    gl.endQuery(clock.TIME_ELAPSED_EXT);
  }

  private sheets(scene: Scene, isMirrored: boolean) {
    const { gl, programs } = this;
    if (scene.sheetCount === 0) return;
    gl.bindVertexArray(this.sheetShape.array);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    this.use(programs.halo, scene, isMirrored);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, scene.sheetCount);
    gl.enable(gl.DEPTH_TEST);
    if (isMirrored) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.use(programs.sheet, scene, isMirrored);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 216, scene.sheetCount);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
  }

  /** Not every program needs all of these. The graphics card ignores the ones it does not know. */
  private use(program: Program, scene: Scene, isMirrored: boolean) {
    const { gl } = this;
    gl.useProgram(program.id);
    const { width, height } = isMirrored ? this.mirror : this.canvas;
    gl.uniform2f(program.at('uSize'), width, height);
    gl.uniform2f(program.at('uShift'), ...scene.shift);
    gl.uniform2f(program.at('uLens'), ...scene.lens);
    gl.uniform3f(program.at('uCamera'), ...scene.camera);
    gl.uniform1f(program.at('uTime'), scene.time);
    gl.uniform1f(program.at('uTravel'), scene.travel);
    gl.uniform1f(program.at('uLight'), scene.light);
    gl.uniform1f(program.at('uScrim'), scene.scrim);
    gl.uniform1f(program.at('uAgreed'), scene.agreed);
    // The mirrored picture is what the water reflects. It knows nothing of the camera going under.
    gl.uniform1f(program.at('uUnder'), isMirrored ? 0 : scene.under);
    gl.uniform1f(program.at('uDepth'), scene.depth);
    gl.uniform1f(program.at('uSunHeight'), scene.palette.sunHeight);
    gl.uniform1f(program.at('uMirrored'), isMirrored ? -1 : 1);
    gl.uniform1f(program.at('uIsPicture'), isMirrored ? 1 : 0);
    for (const key of COLOUR_KEYS) gl.uniform3f(program.at(`u${key[0]!.toUpperCase()}${key.slice(1)}`), ...scene.palette[key]);
  }

  private picture(place: WebGLUniformLocation | null, target: Target) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, target.picture);
    gl.uniform1i(place, 0);
  }

  private program(shape: string, look: string): Program {
    const { gl } = this;
    const id = gl.createProgram();
    for (const [kind, source] of [[gl.VERTEX_SHADER, shape], [gl.FRAGMENT_SHADER, look]] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(id, shader);
    }
    gl.linkProgram(id);
    const places = new Map<string, WebGLUniformLocation | null>();
    return { id, at: (name) => { if (!places.has(name)) places.set(name, gl.getUniformLocation(id, name)); return places.get(name) ?? null; } };
  }

  private instances(most: number) {
    const { gl } = this;
    const array = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, most * NUMBERS_EACH * 4, gl.DYNAMIC_DRAW);
    for (const place of [0, 1]) {
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, 4, gl.FLOAT, false, NUMBERS_EACH * 4, place * 16);
      gl.vertexAttribDivisor(place, 1);
    }
    gl.bindVertexArray(null);
    return { array, buffer };
  }

  private target(hasDepth: boolean): Target {
    const { gl } = this;
    return { frame: gl.createFramebuffer(), picture: gl.createTexture(), depth: hasDepth ? gl.createRenderbuffer() : null, width: 2, height: 2 };
  }

  private shape(target: Target, share: number) {
    const { gl, canvas } = this;
    target.width = Math.max(2, Math.round(canvas.width * share));
    target.height = Math.max(2, Math.round(canvas.height * share));
    gl.bindTexture(gl.TEXTURE_2D, target.picture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, target.width, target.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, name, value);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.picture, 0);
    if (!target.depth) return;
    gl.bindRenderbuffer(gl.RENDERBUFFER, target.depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, target.width, target.height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, target.depth);
  }
}
