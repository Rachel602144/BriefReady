/** The drawing programs for the sea. They run on the graphics card. No library, no pictures: every pixel is worked out here. */

const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}`;

export const FULL_SCREEN = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0, 0.0, 1.0); }`;

/** Sky, sun and water. The water reflects the sky by calculation, and the sheets from a mirrored picture of them. */
export const SEA = `#version 300 es
precision highp float;
uniform vec2 uSize, uShift, uLens;
uniform vec3 uCamera, uZenith, uMid, uHorizon, uSun, uDeep;
uniform float uTime, uTravel, uLight, uScrim, uSunHeight;
uniform sampler2D uMirror;
uniform vec4 uRings[6];
out vec4 colour;
${NOISE}
vec3 sunDirection() { return normalize(vec3(0.0, uSunHeight, -1.0)); }

vec3 skyAt(vec3 ray, bool hasClouds) {
  float up = max(ray.y, 0.0);
  float side = ray.x / max(-ray.z, 0.2);
  vec3 sky = mix(uMid, uZenith, smoothstep(0.02, 0.62, up));
  sky += uHorizon * exp(-up * 9.0) * (0.22 + 0.78 * exp(-side * side * 1.5));
  float toSun = max(dot(ray, sunDirection()), 0.0);
  vec3 light = uSun * (pow(toSun, 24.0) * 0.16 + pow(toSun, 260.0) * 0.5);
  if (hasClouds) {
    vec2 place = ray.xz / (up + 0.16) * vec2(0.55, 1.25) + vec2(uTime * 0.012, uTravel * 0.04);
    float cloud = noise(place) * 0.5 + noise(place * 2.1 + 7.0) * 0.28 + noise(place * 4.3 + 3.0) * 0.15 + noise(place * 9.1) * 0.07;
    cloud = smoothstep(0.42, 0.78, cloud) * smoothstep(0.015, 0.1, up) * (1.0 - smoothstep(0.4, 0.75, up));
    sky = mix(sky, sky * 0.42 + uHorizon * 0.12 * exp(-up * 3.0), cloud * 0.75);
    light *= 1.0 - cloud * 0.35;
    light += uSun * smoothstep(0.99935, 0.99965, toSun) * 1.5;
  }
  return sky + light;
}

float swell(vec2 p) {
  float height = 0.0, size = 0.5;
  for (int octave = 0; octave < 4; octave++) {
    height += size * noise(p + vec2(uTime * 0.32, uTime * 0.21) * (octave % 2 == 0 ? 1.0 : -1.2));
    p = mat2(1.62, 1.18, -1.18, 1.62) * p;
    size *= 0.52;
  }
  return height;
}

void main() {
  vec2 place = gl_FragCoord.xy / uSize;
  vec2 screen = place * 2.0 - 1.0;
  vec3 ray = normalize(vec3((screen - uShift) * uLens, -1.0));
  vec3 result;
  if (ray.y >= -0.0006) result = skyAt(ray, true);
  else {
    float far = uCamera.y / -ray.y;
    vec2 spot = uCamera.xz + ray.xz * far;
    vec2 p = spot * vec2(0.85, 1.35) - vec2(0.0, uTravel);
    float step = 0.02 + far * 0.012;
    float here = swell(p);
    vec2 slope = vec2(swell(p + vec2(step, 0)) - here, swell(p + vec2(0, step)) - here) / step;
    slope *= 0.42 / (1.0 + far * 0.11);
    for (int i = 0; i < 6; i++) {
      vec4 ring = uRings[i];
      if (ring.w <= 0.0) continue;
      vec2 away = spot - ring.xy;
      float distance = length(away) + 0.001, edge = distance - ring.z * 1.7;
      slope += (away / distance) * cos(edge * 11.0) * exp(-abs(edge) * 3.2) * ring.w * 0.55;
    }
    vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));
    vec3 bounce = reflect(ray, normal);
    bounce.y = abs(bounce.y) + 0.002;
    bounce = normalize(bounce);
    float shine = 0.06 + 0.94 * pow(1.0 - max(dot(-ray, normal), 0.0), 4.0);
    result = mix(uDeep, skyAt(bounce, false), clamp(shine + 0.1, 0.0, 1.0));
    float glint = max(dot(bounce, sunDirection()), 0.0);
    result += uSun * (pow(glint, 420.0) * 2.4 + pow(glint, 60.0) * 0.22);
    vec4 sheets = texture(uMirror, clamp(place + vec2(normal.x * 0.09, normal.z * 0.2 - 0.004), 0.001, 0.999));
    float mirrored = 0.42 + shine * 0.5;
    result = result * (1.0 - sheets.a * mirrored) + sheets.rgb * mirrored;
    float side = ray.x / max(-ray.z, 0.2);
    result = mix(result, uMid + uHorizon * (0.22 + 0.78 * exp(-side * side * 1.5)) * 0.8, smoothstep(16.0, 190.0, far) * 0.85);
  }
  result *= mix(uScrim, 1.0, smoothstep(0.12, 0.66, place.x));
  result *= 1.0 - 0.32 * pow(length(screen * vec2(0.72, 0.8)), 2.6);
  result = 1.0 - exp(-result * 1.35 * uLight);
  colour = vec4(result + (hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * 0.006, 1.0);
}`;

/** Puts the finished sea on the screen, with a little film grain. */
export const COPY = `#version 300 es
precision highp float;
uniform sampler2D uPicture;
uniform vec2 uSize;
uniform float uTime;
out vec4 colour;
${NOISE}
void main() {
  vec3 seen = texture(uPicture, gl_FragCoord.xy / uSize).rgb;
  colour = vec4(seen + (hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * 0.024, 1.0);
}`;

const PLACE_SHEET = `
layout(location = 0) in vec4 aPlace; // x, y, z, size
layout(location = 1) in vec4 aPose;  // turn, lean, light, seed
uniform vec2 uShift, uLens;
uniform vec3 uCamera;
uniform float uTime, uMirrored;
out vec2 vUv;
out float vHeight, vFar;
flat out float vLight, vSeed;
vec4 onScreen(vec3 world) {
  world.y *= uMirrored;
  vec3 seen = world - uCamera;
  float w = -seen.z;
  return vec4(seen.xy / uLens + uShift * w, w - 0.2, w);
}`;

/** A sheet of paper, 1 by 1.36, slightly bent, moving a little in the wind. */
export const SHEET_SHAPE = `#version 300 es
precision highp float;
${PLACE_SHEET}
out float vShade;
const float PARTS = 6.0;
void main() {
  int cell = gl_VertexID / 6, corner = gl_VertexID % 6;
  vec2 at = vec2(cell % 6, cell / 6) + vec2(corner == 1 || corner == 2 || corner == 4, corner == 2 || corner == 4 || corner == 5);
  vUv = at / PARTS;
  float bend = sin(uTime * 0.9 + aPose.w * 40.0) * 0.045;
  vec3 local = vec3(vUv.x - 0.5, vUv.y * 1.36, (vUv.x - 0.5) * (vUv.x - 0.5) * 0.34 + sin(vUv.y * 3.0 + uTime + aPose.w * 9.0) * 0.02 + bend * vUv.y);
  float lean = aPose.y;
  local.yz = mat2(cos(lean), sin(lean), -sin(lean), cos(lean)) * local.yz;
  float turn = aPose.x;
  local.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * local.xz;
  vShade = 0.86 + (vUv.x - 0.5) * 0.3 * sin(turn * 1.7 + 0.6);
  vec3 world = aPlace.xyz + local * aPlace.w;
  vHeight = world.y; vLight = aPose.z; vSeed = aPose.w;
  gl_Position = onScreen(world);
  vFar = gl_Position.w;
}`;

/** What is on the paper: a title, lines of text, and the two highlighters of a review. */
export const SHEET_LOOK = `#version 300 es
precision highp float;
in vec2 vUv;
in float vHeight, vFar, vShade;
flat in float vLight, vSeed;
uniform vec3 uHorizon, uMid, uSun;
uniform float uLight, uIsPicture, uAgreed;
out vec4 colour;
${NOISE}
float bar(float value, float low, float high, float soft) { return smoothstep(low - soft, low + soft, value) * (1.0 - smoothstep(high - soft, high + soft, value)); }
float toLine(vec2 p, vec2 a, vec2 b) { vec2 way = b - a; return length(p - a - way * clamp(dot(p - a, way) / dot(way, way), 0.0, 1.0)); }
void main() {
  if (vHeight < 0.0 || vLight < 0.01) discard;
  // Smooth edges, worked out here. Asking the graphics card for smooth edges everywhere costs four times the memory.
  vec2 toEdge = min(vUv, 1.0 - vUv) / fwidth(vUv);
  float cover = clamp(min(toEdge.x, toEdge.y), 0.0, 1.0) * clamp(vHeight / fwidth(vHeight), 0.0, 1.0) * smoothstep(0.0, 0.2, vLight);
  vec3 paper = vec3(1.0, 0.94, 0.82) * vShade * (0.93 + 0.07 * noise(vUv * 60.0));
  vec2 soft = fwidth(vUv) + 0.0005;
  float softLine = soft.y / 0.082;
  float ink = bar(vUv.y, 0.84, 0.885, soft.y) * bar(vUv.x, 0.12, 0.42 + 0.25 * hash(vec2(vSeed, 1.0)), soft.x) * 0.85;
  float row = floor((0.76 - vUv.y) / 0.082);
  if (row >= 0.0 && row < 8.0) {
    float line = fract((0.76 - vUv.y) / 0.082);
    float end = 0.45 + 0.42 * hash(vec2(row, vSeed * 7.0));
    float written = bar(line, 0.36, 0.64, softLine) * bar(vUv.x, 0.12, end, soft.x);
    float marked = bar(line, 0.14, 0.86, softLine);
    if (row == floor(hash(vec2(vSeed, 3.0)) * 4.0)) paper = mix(paper, vec3(0.42, 0.84, 1.0), marked * bar(vUv.x, 0.1, end * 0.8, soft.x));
    if (row == 4.0 + floor(hash(vec2(vSeed, 5.0)) * 4.0)) paper = mix(paper, vec3(1.0, 0.68, 0.22), marked * bar(vUv.x, 0.2, end * 0.9, soft.x));
    ink = max(ink, written * 0.55);
  }
  paper = mix(paper, vec3(0.13, 0.13, 0.2), ink * 0.8);
  if (uAgreed > 0.01) {
    // The last sheet gets a seal, because now both sides mean the same project.
    vec2 at = (vUv - vec2(0.77, 0.15)) * vec2(1.0, 1.36) / uAgreed;
    float edge = soft.x / uAgreed;
    float tick = min(toLine(at, vec2(-0.062, 0.002), vec2(-0.018, -0.044)), toLine(at, vec2(-0.018, -0.044), vec2(0.066, 0.05)));
    vec3 seal = mix(vec3(0.05, 0.55, 0.32), vec3(1.0), 1.0 - smoothstep(0.013 - edge, 0.013 + edge, tick));
    paper = mix(paper, seal, 1.0 - smoothstep(0.125 - edge, 0.125 + edge, length(at)));
  }
  float low = smoothstep(0.0, 0.5, vHeight);
  vec3 lit = paper * (0.2 + 1.35 * vLight) * (0.45 + 0.55 * low) + uSun * 0.1 * vLight + uHorizon * 0.1 * (1.0 - vLight);
  lit = mix(lit, uMid + uHorizon * 0.55, 1.0 - exp(-max(vFar - 6.0, 0.0) * 0.024));
  if (uIsPicture > 0.5) { colour = vec4(lit, 1.0) * cover; return; }
  lit = 1.0 - exp(-lit * 2.3 * uLight);
  colour = vec4(lit, cover);
}`;

/** The light around each sheet. */
export const HALO_SHAPE = `#version 300 es
precision highp float;
${PLACE_SHEET}
void main() {
  vUv = vec2(gl_VertexID == 1 || gl_VertexID == 2 || gl_VertexID == 4, gl_VertexID == 2 || gl_VertexID == 4 || gl_VertexID == 5) * 2.0 - 1.0;
  vec3 world = aPlace.xyz + vec3(vUv.x * 1.9, 0.68 + vUv.y * 1.9, 0.0) * aPlace.w;
  vHeight = aPlace.y; vLight = aPose.z; vSeed = aPose.w;
  gl_Position = onScreen(world);
  vFar = gl_Position.w;
}`;
export const HALO_LOOK = `#version 300 es
precision highp float;
in vec2 vUv;
in float vHeight, vFar;
flat in float vLight, vSeed;
uniform vec3 uSun;
uniform float uLight;
out vec4 colour;
void main() {
  float glow = exp(-dot(vUv, vUv) * 3.4) - 0.034;
  if (glow <= 0.0) discard;
  colour = vec4(mix(vec3(1.0, 0.86, 0.62), uSun, 0.35) * glow * vLight * uLight * 0.42 * exp(-vFar * 0.045), 0.0);
}`;

/** Every star, on the graphics card. Places are in CSS pixels, so they line up with the text on the page. */
export const STAR_SHAPE = `#version 300 es
precision highp float;
layout(location = 0) in vec4 aSpot; // x, y, half length, half width
layout(location = 1) in vec4 aLook; // angle, tone, strength, 1 for a streak
uniform vec2 uScreen;
uniform vec3 uTones[5];
out vec2 vUv;
flat out vec3 vTone;
flat out vec2 vLook;
void main() {
  vUv = vec2(gl_VertexID == 1 || gl_VertexID == 2 || gl_VertexID == 4, gl_VertexID == 2 || gl_VertexID == 4 || gl_VertexID == 5) * 2.0 - 1.0;
  vec2 local = vUv * aSpot.zw;
  float c = cos(aLook.x), s = sin(aLook.x);
  vec2 at = aSpot.xy + vec2(c * local.x - s * local.y, s * local.x + c * local.y);
  gl_Position = vec4(at / uScreen * vec2(2, -2) + vec2(-1, 1), 0.0, 1.0);
  vTone = uTones[int(aLook.y + 0.5)];
  vLook = aLook.zw;
}`;
export const STAR_LOOK = `#version 300 es
precision highp float;
in vec2 vUv;
flat in vec3 vTone;
flat in vec2 vLook;
out vec4 colour;
void main() {
  if (vLook.y > 0.5) {
    // A streak is bright at the front and fades to nothing behind.
    float along = smoothstep(-1.0, 1.0, vUv.x);
    colour = vec4(mix(vTone, vec3(1.0), along * 0.35) * along * (1.0 - vUv.y * vUv.y) * vLook.x, 0.0);
    return;
  }
  float middle = length(vUv);
  if (middle >= 1.0) discard;
  float glow = middle < 0.2 ? 1.0 : middle < 0.45 ? mix(1.0, 0.35, (middle - 0.2) / 0.25) : 0.35 * (1.0 - (middle - 0.45) / 0.55);
  colour = vec4(mix(vec3(1.0), vTone, smoothstep(0.0, 0.2, middle)) * glow * vLook.x, 0.0);
}`;
