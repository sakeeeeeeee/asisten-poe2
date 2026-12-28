// The passive tree of the opening. Two pictures of the same place, dark and lit, and a map that says when each spot
// lights up. The name is carved and lit here, so that it can be any name. The pictures come from packaging/tampilan.

type Point = readonly [number, number];
/** A matrix of three by three, row by row. */
type Matrix = number[];

/** What is ready: nothing yet, the engine, or the character too. */
export type Stage = 0 | 1 | 2;
/** How far the light has come: over the tree (from 0 to 1), and from the middle of the name outwards. */
export type Light = { tree: number; name: number };

/** Where the name lies in the pictures, on the stone: the corners above left, above right, below right, below left. */
export const NAME_PLACE: Point[] = [[0.30673, 0.39781], [0.69327, 0.39781], [0.71495, 0.56315], [0.28505, 0.56315]];

/** From a square of 1 by 1 to these corners: above left, above right, below right, below left. */
export function throughCorners([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]: readonly Point[]): Matrix {
  const [dx1, dx2, dy1, dy2] = [x1 - x2, x3 - x2, y1 - y2, y3 - y2];
  const [sx, sy, det] = [x0 - x1 + x2 - x3, y0 - y1 + y2 - y3, dx1 * dy2 - dx2 * dy1];
  const g = (sx * dy2 - dx2 * sy) / det;
  const h = (dx1 * sy - sx * dy1) / det;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}

export function invert([a, b, c, d, e, f, g, h, i]: Matrix): Matrix {
  const [A, B, C] = [e * i - f * h, f * g - d * i, d * h - e * g];
  const det = a * A + b * B + c * C;
  return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((v) => v / det);
}

export const multiply = (a: Matrix, b: Matrix): Matrix =>
  Array.from({ length: 9 }, (_, i) => [0, 1, 2].reduce((sum, k) => sum + a[Math.floor(i / 3) * 3 + k] * b[k * 3 + (i % 3)], 0));

export function project([a, b, c, d, e, f, g, h, i]: Matrix, u: number, v: number): [number, number] {
  const z = g * u + h * v + i;
  return [(a * u + b * v + c) / z, (d * u + e * v + f) / z];
}

/** Which part of a picture of 1.6 to 1 fills a window: left, top, width, height. */
export function cropFor(width: number, height: number): [number, number, number, number] {
  const wide = width / height;
  return wide > 1.6 ? [0, (1 - 1.6 / wide) / 2, 1, 1.6 / wide] : [(1 - wide / 1.6) / 2, 0, wide / 1.6, 1];
}

/** How far the light may go, and how eagerly it does. It only passes a stage that is really over. */
const STAGES = [{ limit: 0.49, eager: 1.55 }, { limit: 0.77, eager: 4 }, { limit: 1.1, eager: 6.5 }] as const;

/** Moves the light on. seconds: since the last time, however long that is. */
export function advance(light: Light, stage: Stage, seconds: number): void {
  const { limit, eager } = STAGES[stage];
  light.tree += Math.max(0, Math.min((limit - light.tree) * (1 - Math.exp(-eager * seconds)), 1.8 * seconds));
  if (stage === 2) light.name = Math.min(1.15, light.name + 3.4 * seconds);
}

const VERTEX = `attribute vec2 p; varying vec2 uv; void main() { uv = p * .5 + .5; uv.y = 1. - uv.y; gl_Position = vec4(p, 0., 1.); }`;
const FRAGMENT = `precision highp float; varying vec2 uv;
uniform sampler2D dark, lit, dim, when, name; uniform mat3 toName; uniform vec4 crop; uniform float tree, front, flick, clock, nameT;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float cloud(vec2 p) { return .55 * noise(p) + .28 * noise(p * 2.3 + 7.) + .17 * noise(p * 5.1 + 19.); }
void main() {
  vec2 q = crop.xy + uv * crop.zw;
  vec3 a = texture2D(dark, q).rgb, b = texture2D(lit, q).rgb, c = texture2D(dim, q).rgb;
  // Candles: together a little less or more bright, never the same twice.
  vec3 low = max(a - c, 0.) * flick; a -= low; b -= low;
  float at = texture2D(when, q).r, on = smoothstep(at - .01, at + .07, tree), edge = exp(-pow((tree - at - .03) / .035, 2.)) * front;
  vec3 gain = max(b - a, 0.); float shimmer = .94 + .06 * sin(clock * 2.1 + at * 40.);
  vec3 col = a + gain * on * shimmer + gain * edge * 1.25 * smoothstep(.16, .5, max(gain.r, gain.g));
  // The name, on the stone: from the picture to the plane of the disc.
  vec3 h = toName * vec3(q, 1.); vec2 n = h.xy / h.z;
  if (h.z > 0. && n.x > 0. && n.x < 1. && n.y > 0. && n.y < 1.) {
    vec2 rough = (vec2(noise(n * vec2(300., 90.)), noise(n * vec2(300., 90.) + 9.)) - .5) * vec2(.0022, .0056);
    vec3 m = texture2D(name, n + rough).rgb; float inside = smoothstep(.42, .58, m.r);
    vec2 e = vec2(1. / 1024., 1. / 400.);
    float up = texture2D(name, n + rough - vec2(0., e.y * 1.6)).g - texture2D(name, n + rough + vec2(0., e.y * 1.6)).g;
    float side = texture2D(name, n + rough - vec2(e.x * 1.6, 0.)).g - texture2D(name, n + rough + vec2(e.x * 1.6, 0.)).g;
    // Cold: a groove, dark along its upper wall, with some light on the lower one.
    vec3 cold = col * (1. - .52 * inside) * (1. + clamp(-up * 1.5 - side * .5, -.75, .85) * (1. - inside * .35)) + vec3(.30, .26, .20) * max(-up, 0.) * .22;
    float mine = nameT - .82 * abs(n.x - .5) * 2., hot = smoothstep(0., .16, mine), first = exp(-pow((mine - .08) / .07, 2.));
    float deep = smoothstep(.55, 1., m.g), grain = cloud(n * vec2(26., 9.) + vec2(clock * .05, 0.));
    vec3 ember = mix(vec3(.80, .30, .035), vec3(1., .72, .24), clamp(deep * .75 + (grain - .42) * 1.5, 0., 1.));
    ember = mix(ember, vec3(1., .93, .66), clamp(deep * grain * 1.15 - .18, 0., 1.) + first * .55);
    vec3 glowing = mix(col, ember, inside);
    glowing += (vec3(1., .50, .13) * pow(m.b, 1.25) * .46 + vec3(1., .62, .22) * m.g * .16) * (1. - inside) * (.95 + .05 * sin(clock * 2.6));
    col = mix(cold, glowing, hot) + vec3(1., .6, .2) * first * m.b * .35;
  }
  gl_FragColor = vec4(col, 1.);
}`;

/** The canvas on which a name is drawn before it is carved: as wide as the place for it, seen from above. */
const CARVING = { width: 1536, height: 600, widest: 1160, tall: 1.2 };
export const NAME_FONT = '"Alegreya SC", serif';

/** How large the letters are, compared with NAME_PLACE. */
type Letters = { width: number; height: number };
type Frame = Light & { /** The edge of the light, brighter than the rest. */ front: number; /** How much the candles have dimmed, from 0 to 1. */ flick: number; /** In seconds. */ clock: number };

export type Tree = {
  letters: Letters;
  draw(frame: Frame): void;
  /** From the place of the name (0 to 1) to the pixels of the window. */
  place(u: number, v: number): [number, number];
  close(): void;
};

/** Draws the name three times: sharp in red, soft in green for the depth of the groove, and wide in blue for its glow. */
function drawName(name: string): { image: ImageData; letters: Letters } {
  const { width, height, widest, tall } = CARVING;
  const context = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true })!;
  let size = 300;
  const measure = () => {
    context.font = `800 ${size}px ${NAME_FONT}`;
    return context.measureText(name);
  };
  let box = measure();
  if (box.width > widest) {
    size *= widest / box.width;
    box = measure();
  }
  const draw = (blur: number) => {
    context.filter = "none";
    context.fillStyle = "#000";
    context.fillRect(0, 0, width, height);
    context.save();
    context.translate(width / 2, height / 2);
    // Seen from the side everything looks lower.
    context.scale(1, tall);
    context.filter = `blur(${blur}px)`;
    context.fillStyle = "#fff";
    context.textAlign = "center";
    context.fillText(name, 0, (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2);
    context.restore();
    return context.getImageData(0, 0, width, height);
  };
  const k = size / 300;
  const [image, soft, wide] = [draw(1.2), draw(9 * k), draw(38 * k + 6)];
  for (let i = 0; i < image.data.length; i += 4) {
    image.data[i + 1] = soft.data[i];
    image.data[i + 2] = Math.min(255, wide.data[i] * 1.5);
  }
  return { image, letters: { width: box.width / width, height: ((box.actualBoundingBoxAscent + box.actualBoundingBoxDescent) * tall) / height } };
}

export type Pictures = { dark: ImageBitmap; lit: ImageBitmap; dim: ImageBitmap; when: ImageBitmap };

/** The tree on this canvas, with this name in it, or null when the computer cannot draw it. The canvas is still free then. */
export function makeTree(canvas: HTMLCanvasElement, { dark, lit, dim, when }: Pictures, name: string): Tree | null {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.bindAttribLocation(program, 0, "p");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "WebGL");
  gl.useProgram(program);
  // One triangle that covers everything.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const { image, letters } = drawName(name);
  Object.entries({ dark, lit, dim, when, name: image }).forEach(([uniform, picture], unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, picture);
    gl.uniform1i(gl.getUniformLocation(program, uniform), unit);
  });
  const toPicture = throughCorners(NAME_PLACE);
  const m = invert(toPicture);
  gl.uniformMatrix3fv(gl.getUniformLocation(program, "toName"), false, [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]);
  const at = Object.fromEntries(["crop", "tree", "nameT", "front", "flick", "clock"].map((uniform) => [uniform, gl.getUniformLocation(program, uniform)]));

  return {
    letters,
    draw({ tree, name, front, flick, clock }) {
      const [wide, high] = [canvas.clientWidth, canvas.clientHeight];
      fitCanvas(canvas);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform4fv(at.crop, cropFor(wide, high));
      for (const [uniform, value] of Object.entries({ tree, nameT: name, front, flick, clock })) gl.uniform1f(at[uniform], value);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    place(u, v) {
      const [left, top, width, height] = cropFor(canvas.clientWidth, canvas.clientHeight);
      const [x, y] = project(toPicture, u, v);
      return [((x - left) / width) * canvas.clientWidth, ((y - top) / height) * canvas.clientHeight];
    },
    close: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  };
}

/** As many pixels as the screen has, but not more than one and a half for each of the page. Says how many that is. */
export function fitCanvas(canvas: HTMLCanvasElement): number {
  const k = Math.min(devicePixelRatio, 1.5);
  const [width, height] = [Math.round(canvas.clientWidth * k), Math.round(canvas.clientHeight * k)];
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  return k;
}

/** One picture that does not move, for a computer without WebGL. */
export function drawStill(canvas: HTMLCanvasElement, picture: ImageBitmap): void {
  fitCanvas(canvas);
  const [left, top, width, height] = cropFor(canvas.clientWidth, canvas.clientHeight);
  canvas.getContext("2d")?.drawImage(picture, left * picture.width, top * picture.height, width * picture.width, height * picture.height, 0, 0, canvas.width, canvas.height);
}
