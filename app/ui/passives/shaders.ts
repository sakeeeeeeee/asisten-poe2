// What the graphics card runs for the light in the passive tree. All light is worked out much brighter than a screen can show, spread by
// the bloom, and only then brought back to what the screen can do. That is what makes it look like light and not like paint.

const HEAD = `#version 300 es
precision highp float;
`;

const HASH = `
float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float noise(float x) { float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.), f * f * (3. - 2. * f)); }
`;

/** Lights that left the start one after the other. at: how far this place is from the start. Each is a sharp head with a long tail. */
const PULSE = `
float pulse(float at, float time, float speed, float gap, float tail) {
  float x = (time * speed - at) / gap;
  float behind = fract(x) * gap;
  float strength = .45 + .55 * hash(floor(x));
  return strength * (exp(-behind / tail) * smoothstep(0., 26., behind) + exp(-(gap - behind) / 20.) * .5);
}
/** What runs through everything that is taken: two currents of which one is slower, so that it never repeats. */
float current(float at, float time) {
  return pulse(at, time, 330., 2300., 430.) + .4 * pulse(at + 700., time, 205., 1490., 260.);
}
`;

const COLOURS = `
const vec3 GOLD = vec3(1., .40, .055);
const vec3 WARM = vec3(1., .62, .23);
const vec3 EMBER = vec3(1., .075, .012);
const vec3 MOON = vec3(.36, .60, 1.);
`;

const TO_SCREEN = `
uniform vec2 uCenter, uSize;
uniform float uZoom;
vec2 onScreen(vec2 at) { return (at - uCenter) * uZoom + uSize * .5; }
vec4 clip(vec2 pixel) { return vec4(pixel / uSize * vec2(2., -2.) + vec2(-1., 1.), 0., 1.); }
`;

/** The connections. aData: how far from the start, the side of the line, what kind of light, and when it began or a number of its own. */
export const LINE_VERTEX = `${HEAD}${TO_SCREEN}
in vec2 aPlace, aNormal;
in vec4 aData;
uniform float uHalf;
out vec2 vAt;
flat out vec2 vKind;
void main() {
  gl_Position = clip(onScreen(aPlace) + aNormal * aData.y * uHalf);
  vAt = vec2(aData.x, aData.y * uHalf);
  vKind = aData.zw;
}`;

export const LINE_FRAGMENT = `${HEAD}${HASH}${PULSE}${COLOURS}
uniform float uTime, uZoom, uFront, uBurn, uSince, uLostLength;
in vec2 vAt;
flat in vec2 vKind;
out vec4 light;
void main() {
  float at = vAt.x;
  float thin = max(.75, 4.2 * uZoom);
  float core = exp(-vAt.y * vAt.y / (thin * thin));
  float wide = exp(-abs(vAt.y) / (thin * 2.4)) * .22;
  vec3 colour = vec3(0.);
  if (vKind.x < .5) { // What the character has.
    float flow = current(at, uTime);
    float shimmer = .75 + .5 * noise(at * .006 - uTime * .35);
    colour = GOLD * .10 * shimmer * core + mix(GOLD, WARM, clamp(flow * .8, 0., 1.)) * flow * flow * 2.3 * (core + wide);
  } else if (vKind.x < 1.5) { // The way ahead: drawn by a light that runs along it.
    float behind = uFront - at;
    if (behind < 0.) discard;
    float head = exp(-behind / 70.) * smoothstep(0., 18., behind);
    float cooling = exp(-behind / 900.);
    float flow = pulse(at, uTime, 560., 1250., 330.);
    colour = mix(GOLD, WARM, .35) * (.30 + .45 * cooling) * core + WARM * (head * 5. + flow * flow * 2.) * (core + wide);
  } else if (vKind.x < 2.5) { // What is given back: it burns from the ends towards what stays.
    float done = 1. - at / max(1., uLostLength);
    float past = uBurn * 1.35 - done - (noise(at * .021) - .5) * .2;
    float edge = past < 0. ? exp(past * 16.) : exp(-past * 9.);
    float smoulder = noise(at * .012 + uTime * .22) * noise(at * .031 - uTime * .5 + 40.);
    vec3 burning = mix(EMBER, vec3(1., .50, .16), edge) * edge * 4.2;
    // It glows on for a while, and then leaves the eye to what is new.
    float calm = mix(.16, 1., exp(-max(0., uSince - 1.6) * .75));
    vec3 ember = EMBER * (.16 + 1.7 * smoulder * smoulder) * smoothstep(0., .1, past) * calm;
    colour = (past < 0. ? GOLD * .5 * core : vec3(0.)) + burning * (core + wide) + ember * (core + wide * .8);
  } else { // What the search is trying: like moonlight, there for a moment.
    float age = (uTime - vKind.y) / 1.25;
    float drawn = smoothstep(0., .3, age - .12 * hash(at * .01));
    float fade = 1. - smoothstep(.35, 1., age);
    colour = MOON * drawn * fade * .5 * (core + wide) * (.7 + .3 * noise(at * .02 + uTime * 2.));
  }
  light = vec4(colour, 1.);
}`;

/** The passives themselves. aData: how far from the start, what kind, how large, and when it began or a number of its own. */
export const STAR_VERTEX = `${HEAD}${HASH}${PULSE}${TO_SCREEN}
in vec2 aCorner, aPlace;
in vec4 aData;
uniform float uTime, uFront, uFrontSpeed;
out vec2 vOut;
flat out vec4 vData;
flat out float vRadius;
/** How bright it is now, worked out once and not for every pixel. */
flat out float vNow;
flat out float vReach;
void main() {
  float kind = aData.y, r = max(kind > 3.5 && kind < 4.5 ? 2.2 : 3., aData.z * uZoom);
  // No larger than its light: most of the work is in the pixels.
  float reach = 0.;
  vNow = 0.;
  if (kind < 1.5) {
    vNow = current(aData.x, uTime);
    float peak = vNow * vNow;
    reach = kind < .5 ? (peak < .015 ? 0. : r * 3. + 3.) : r * (2.8 + 1.6 * peak) + 4.;
  } else if (kind < 2.5) {
    vNow = (uFront - aData.x) / uFrontSpeed;
    reach = vNow < 0. ? 0. : r * mix(3., 5.2, exp(-vNow)) + 6.;
  } else if (kind < 3.5) {
    vNow = .35 + .65 * noise(uTime * .9 + 50. * aData.w);
    reach = r * 3.4 + 4.;
  } else if (kind < 4.5) {
    float age = (uTime - aData.w) / 1.25;
    vNow = smoothstep(0., .16, age) * (1. - smoothstep(.3, 1., age)) * (.45 + .55 * hash(aData.x + 1.));
    reach = vNow < .01 ? 0. : 22.;
  } else {
    // From far away they are close together, and would become one large spot.
    vNow = aData.w * (.85 + .15 * sin(uTime * .7 + aData.x)) * mix(.22, 1., smoothstep(.035, .13, uZoom));
    reach = r * 3.2 + 4.;
  }
  vRadius = r;
  vReach = max(reach, 1.);
  vOut = aCorner * reach;
  vData = aData;
  gl_Position = clip(onScreen(aPlace) + vOut);
}`;

export const STAR_FRAGMENT = `${HEAD}${COLOURS}
uniform float uTime, uBurn, uSince, uLostLength;
in vec2 vOut;
flat in vec4 vData;
flat in float vRadius;
flat in float vNow;
flat in float vReach;
out vec4 light;
/** The thin cross that a bright light makes in a lens. */
float glint(vec2 p, float size) {
  vec2 q = abs(p) / size;
  return exp(-q.x * 3.2) * exp(-q.y * 26.) + exp(-q.y * 3.2) * exp(-q.x * 26.);
}
void main() {
  float kind = vData.y, at = vData.x, far = length(vOut), r = vRadius;
  float rim = exp(-pow((far - r) / max(.8, r * .13), 2.));
  float halo = exp(-far / (r * .9)) ;
  float inside = 1. - smoothstep(r * .5, r * 1.05, far);
  vec3 colour = vec3(0.);
  if (kind < 1.5) { // What the character has: it answers when a light passes. 0: a small one, 1: a notable.
    float flow = vNow;
    float breath = .5 + .5 * sin(uTime * .8 + 6.3 * vData.w);
    float strength = kind < .5 ? flow * flow * .8 : .15 + .11 * breath + 1.5 * flow * flow;
    colour = mix(GOLD, WARM, clamp(flow, 0., 1.)) * strength * (rim * .9 + halo * .55 + inside * .22);
    if (kind > .5) colour += WARM * glint(vOut, r * 3.4) * flow * flow * 1.2;
  } else if (kind < 2.5) { // New: it lights up when the way has come this far.
    float age = vNow;
    float flash = exp(-age * 2.6) * smoothstep(0., .07, age);
    float ring = exp(-pow((far - r * (1. + 3. * (1. - exp(-age * 2.6)))) / (1.2 + r * .16), 2.)) * exp(-age * 3.);
    float breath = .5 + .5 * sin(uTime * 1.1 + 6.3 * vData.w);
    colour = WARM * (flash * 1.5 * halo + ring * .8 + glint(vOut, r * 3.8) * (flash * 2.6 + .10)) + mix(GOLD, WARM, .35) * (.26 + .13 * breath) * (rim + halo * .45);
  } else if (kind < 3.5) { // Given back.
    float past = uBurn * 1.35 - (1. - at / max(1., uLostLength));
    float hot = past < 0. ? 0. : exp(-past * 7.);
    colour = past < 0. ? GOLD * .3 * rim : mix(EMBER, vec3(1., .5, .16), hot) * (hot * 2.6 + .42 * vNow * mix(.3, 1., exp(-max(0., uSince - 1.6) * .75))) * (halo * .8 + rim * .6);
  } else if (kind < 4.5) { // Being tried.
    colour = MOON * vNow * (exp(-far / 2.4) * 1.5 + glint(vOut, 15.) * 1.1 + halo * .15);
  } else { // Worth going to: 5 for damage, 6 for survival. How much is in the last number.
    vec3 own = kind < 5.5 ? vec3(.85, .17, .03) : vec3(.03, .55, .24);
    colour = own * vNow * (rim * .55 + halo * .5);
  }
  // Gone before the edge of its square, which nobody may see.
  float left = 1. - smoothstep(.45, 1., far / vReach);
  light = vec4(colour * left * left, 1.);
}`;

/** Sparks that come off what burns. Nothing is remembered: every one is worked out from the time. */
export const SPARK_VERTEX = `${HEAD}${HASH}${TO_SCREEN}
in vec2 aPlace;
in vec2 aData; // How far from the start, and a number of its own.
uniform float uTime, uBurn, uSince, uLostLength;
out float vHeat;
void main() {
  float seed = aData.y;
  float past = uBurn * 1.35 - (1. - aData.x / max(1., uLostLength));
  float pace = mix(.22, .5, hash(seed));
  float round = uTime * pace + hash(seed + 1.);
  float life = fract(round), turn = floor(round);
  float side = hash(seed + 3.1 * turn);
  // Many in the beginning, and a few that go on.
  float often = mix(.16, 1., exp(-max(0., uSince - 1.) * .55));
  float isThere = step(hash(seed * 1.7 + turn), often) * step(.02, past);
  vec2 drift = vec2((side - .5) * 60. + 46. * sin(life * 4.2 + seed) * life + 22. * sin(uTime * 1.3 + seed * 3.) * life, -330. * life * (.5 + .7 * hash(seed + 7.)));
  gl_Position = clip(onScreen(aPlace + drift));
  gl_PointSize = max(1.4, 9. * uZoom) * (1.1 - .7 * life);
  vHeat = isThere * smoothstep(0., .06, life) * pow(1. - life, 1.6) * (.6 + .4 * sin(uTime * 17. + seed * 9.));
  if (vHeat <= 0.) gl_Position = vec4(2., 2., 0., 1.);
}`;

export const SPARK_FRAGMENT = `${HEAD}
in float vHeat;
out vec4 light;
void main() {
  float far = length(gl_PointCoord - .5) * 2.;
  light = vec4(mix(vec3(1., .09, .015), vec3(1., .48, .14), vHeat * vHeat) * vHeat * 7. * (1. - smoothstep(.3, 1., far)), 1.);
}`;

/** Dust in the air. It has no light of its own: it shows what falls on it. */
export const DUST_VERTEX = `${HEAD}${HASH}
in float aSeed;
uniform vec2 uSize, uShift;
uniform float uTime;
uniform sampler2D uWide;
out vec3 vLight;
void main() {
  vec2 at = vec2(hash(aSeed), hash(aSeed + 31.7)) * uSize - uShift * (.5 + .5 * hash(aSeed + 5.));
  at += vec2(sin(uTime * .16 + aSeed), cos(uTime * .13 + aSeed * 1.7)) * 26. + vec2(0., -uTime * (3. + 5. * hash(aSeed + 9.)));
  vec2 place = fract(at / uSize);
  gl_Position = vec4(place * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
  gl_PointSize = 1.2 + 1.6 * hash(aSeed + 3.);
  float twinkle = .55 + .45 * sin(uTime * (1. + hash(aSeed + 2.)) + aSeed * 5.);
  vLight = textureLod(uWide, vec2(place.x, 1. - place.y), 0.).rgb * twinkle * 1.6;
}`;

export const DUST_FRAGMENT = `${HEAD}
in vec3 vLight;
out vec4 light;
void main() {
  float far = length(gl_PointCoord - .5) * 2.;
  light = vec4((vec3(1.) - exp(-vLight)) * (1. - smoothstep(.2, 1., far)), 1.);
}`;

export const SCREEN_VERTEX = `${HEAD}
out vec2 vPlace;
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vPlace = corner;
  gl_Position = vec4(corner * 2. - 1., 0., 1.);
}`;

/** Half the size, from thirteen places, so that small lights do not flicker while they move. */
export const DOWN_FRAGMENT = `${HEAD}
uniform sampler2D uFrom;
uniform vec2 uStep;
in vec2 vPlace;
out vec4 light;
vec3 at(float x, float y) { return texture(uFrom, vPlace + vec2(x, y) * uStep).rgb; }
void main() {
  vec3 inner = at(-1., -1.) + at(1., -1.) + at(-1., 1.) + at(1., 1.);
  vec3 cross = at(0., -2.) + at(-2., 0.) + at(2., 0.) + at(0., 2.);
  vec3 outer = at(-2., -2.) + at(2., -2.) + at(-2., 2.) + at(2., 2.);
  light = vec4(at(0., 0.) * .125 + inner * .125 + cross * .0625 + outer * .03125, 1.);
}`;

export const UP_FRAGMENT = `${HEAD}
uniform sampler2D uFrom;
uniform vec2 uStep;
uniform float uStrength;
in vec2 vPlace;
out vec4 light;
vec3 at(float x, float y) { return texture(uFrom, vPlace + vec2(x, y) * uStep).rgb; }
void main() {
  light = vec4((at(0., 0.) * 4. + (at(-1., 0.) + at(1., 0.) + at(0., -1.) + at(0., 1.)) * 2. + at(-1., -1.) + at(1., -1.) + at(-1., 1.) + at(1., 1.)) / 16. * uStrength, 1.);
}`;

/** The surface of the stone, once: which way every place of it faces, and how light it is. It repeats without a seam. */
export const STONE_FRAGMENT = `${HEAD}
in vec2 vPlace;
out vec4 light;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float grain(vec2 p, float size) {
  p *= size;
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  #define corner(x, y) hash(mod(i + vec2(x, y), size))
  return mix(mix(corner(0., 0.), corner(1., 0.), f.x), mix(corner(0., 1.), corner(1., 1.), f.x), f.y);
}
float height(vec2 p) {
  float sum = 0., strength = .5, size = 5.;
  for (int i = 0; i < 6; i++) { sum += strength * grain(p + float(i) * .37, size); strength *= .56; size *= 2.; }
  // Fine cracks where two large shapes meet.
  float crack = 1. - smoothstep(0., .035, abs(grain(p + .11, 7.) - grain(p + .53, 9.)));
  return sum - .16 * crack;
}
void main() {
  float e = 1. / 512.;
  vec2 slope = vec2(height(vPlace + vec2(e, 0.)) - height(vPlace - vec2(e, 0.)), height(vPlace + vec2(0., e)) - height(vPlace - vec2(0., e)));
  vec3 normal = normalize(vec3(-slope * 15., 1.));
  light = vec4(normal * .5 + .5, height(vPlace));
}`;

/** Everything together: the light, its bloom, and the stone that it falls on. */
export const LAST_FRAGMENT = `${HEAD}
uniform sampler2D uLight, uBloom, uWide, uStone;
uniform vec2 uSize, uCenter, uWideStep;
uniform float uZoom, uRise;
in vec2 vPlace;
out vec4 screen;
float bright(vec3 c) { return dot(c, vec3(.3, .55, .15)); }
void main() {
  vec3 light = texture(uLight, vPlace).rgb;
  vec3 bloom = texture(uBloom, vPlace).rgb;
  vec3 wide = texture(uWide, vPlace).rgb;
  // Light comes from where it is brighter. So the slope of what is spread wide says how it falls on the stone.
  vec2 e = uWideStep * 1.6;
  vec2 slope = vec2(
    bright(texture(uWide, vPlace + vec2(e.x, 0.)).rgb) - bright(texture(uWide, vPlace - vec2(e.x, 0.)).rgb),
    bright(texture(uWide, vPlace + vec2(0., e.y)).rgb) - bright(texture(uWide, vPlace - vec2(0., e.y)).rgb));
  float level = bright(wide);
  vec3 from = normalize(vec3(slope / (level + .004) * 1.5, .55));
  vec2 pixel = vec2(vPlace.x, 1. - vPlace.y) * uSize;
  // The stone moves along with the tree, and gets no coarser from further away.
  vec4 stone = texture(uStone, ((pixel - uSize * .5) + uCenter * uZoom) / 460.);
  vec3 normal = normalize((stone.xyz * 2. - 1.) * vec3(1., -1., 1.));
  float falls = pow(max(0., dot(normal, from)), 1.7);
  float shine = pow(max(0., dot(reflect(-from, normal), vec3(0., 0., 1.))), 22.);
  vec3 lit = wide * (falls * (.1 + 1.9 * stone.a * stone.a) * 1.5 + shine * .8);
  vec3 sum = (light * .95 + bloom * .62 + lit) * uRise;
  // What is bright keeps its colour, and only the very brightest turns white. The faintest end is darkened, or it would look like fog.
  float most = max(sum.r, max(sum.g, sum.b)) + 1e-5;
  float tone = clamp(most * (2.51 * most + .03) / (most * (2.43 * most + .59) + .14), 0., 1.);
  vec3 shown = mix(sum / most, vec3(1., .93, .80), .8 * smoothstep(1.1, 7., most)) * tone;
  shown = pow(shown, vec3(1. / 2.2));
  // Without this the soft ends of the light show steps.
  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;
  screen = vec4(shown + dither / 255., 1.);
}`;
