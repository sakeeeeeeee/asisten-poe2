// The light in the passive tree, worked out by the graphics card. Drawn on a picture of its own above the tree. Without a graphics card
// that can do this there is no light that moves, and the tree itself is still there.
import { type Camera, type Size, SIZES } from "./camera.ts";
import type { Scene } from "./draw.ts";
import { pointOn, type Strand } from "./flow.ts";
import { DOWN_FRAGMENT, DUST_FRAGMENT, DUST_VERTEX, LAST_FRAGMENT, LINE_FRAGMENT, LINE_VERTEX, SCREEN_VERTEX, SPARK_FRAGMENT, SPARK_VERTEX, STAR_FRAGMENT, STAR_VERTEX, STONE_FRAGMENT, UP_FRAGMENT } from "./shaders.ts";

/** Numbers that the shaders know: what kind of light a connection or a passive has. */
export const LINES = { own: 0, ahead: 1, lost: 2, trying: 3 } as const;
export const STARS = { own: 0, notable: 1, ahead: 2, lost: 3, trying: 4, damage: 5, survival: 6 } as const;

/** at: how far it is from the start. since: when it began in seconds, or another number of its own. */
export type LitLine = { strand: Strand; kind: number; since: number };
export type LitStar = { id: number; kind: number; at: number; since: number };

export type Moment = {
  camera: Camera;
  size: Size;
  /** In seconds. */
  time: number;
  /** How far the light has come on the way ahead, and how fast it goes. */
  front: number;
  frontSpeed: number;
  /** 0: nothing has burnt yet, 1: all of it. since: for how many seconds it does. */
  burn: number;
  burnsSince: number;
  /** How long the way is from the start to the end of what is given back. */
  lostLength: number;
  /** From 0 to 1: how much of the light there is yet. */
  rise: number;
};

const [LINE_FLOATS, STAR_FLOATS, SPARK_FLOATS] = [8, 6, 4];
/** Pixels to both sides of a line. The bloom does the rest. */
const HALF = 7;
const [MIPS, DUST, STONE] = [6, 170, 512];

type Program = { program: WebGLProgram; at: (name: string) => WebGLUniformLocation | null };
type Programs = Record<"line" | "star" | "spark" | "dust" | "down" | "up" | "last" | "stone", Program>;

/** Hands everything to the graphics card at once, which gets it ready beside what goes on here. */
function prepare(gl: WebGL2RenderingContext): Programs {
  const link = (vertex: string, fragment: string, names: string[] = []): Program => {
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    names.forEach((name, i) => gl.bindAttribLocation(program, i, name));
    gl.linkProgram(program);
    const known = new Map<string, WebGLUniformLocation | null>();
    return { program, at: (name) => (known.has(name) ? known.get(name)! : (known.set(name, gl.getUniformLocation(program, name)), known.get(name)!)) };
  };
  return {
    line: link(LINE_VERTEX, LINE_FRAGMENT, ["aPlace", "aNormal", "aData"]), star: link(STAR_VERTEX, STAR_FRAGMENT, ["aCorner", "aPlace", "aData"]),
    spark: link(SPARK_VERTEX, SPARK_FRAGMENT, ["aPlace", "aData"]), dust: link(DUST_VERTEX, DUST_FRAGMENT, ["aSeed"]),
    down: link(SCREEN_VERTEX, DOWN_FRAGMENT), up: link(SCREEN_VERTEX, UP_FRAGMENT), last: link(SCREEN_VERTEX, LAST_FRAGMENT), stone: link(SCREEN_VERTEX, STONE_FRAGMENT),
  };
}
type Picture = { texture: WebGLTexture; buffer: WebGLFramebuffer; width: number; height: number };

export class TreeLight {
  readonly #gl: WebGL2RenderingContext;
  readonly #programs: Programs;
  readonly #lines: { array: WebGLVertexArrayObject; buffer: WebGLBuffer };
  readonly #stars: { array: WebGLVertexArrayObject; buffer: WebGLBuffer };
  readonly #sparks: { array: WebGLVertexArrayObject; buffer: WebGLBuffer };
  readonly #dust: WebGLVertexArrayObject;
  readonly #nothing: WebGLVertexArrayObject;
  readonly #stone: WebGLTexture;
  #counts = { lines: 0, stars: 0, sparks: 0 };
  #light: Picture | null = null;
  #mips: Picture[] = [];

  /** null: this computer cannot do it, or only so slowly that it would be in the way. Takes a moment, in which the page goes on. */
  static async make(canvas: HTMLCanvasElement): Promise<TreeLight | null> {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "low-power", failIfMajorPerformanceCaveat: true });
    if (!gl || !gl.getExtension("EXT_color_buffer_float") || !gl.getExtension("OES_texture_float_linear")) return null;
    try {
      const programs = prepare(gl);
      const parallel = gl.getExtension("KHR_parallel_shader_compile");
      const isReady = () => !parallel || gl.isContextLost() || Object.values(programs).every(({ program }) => gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR));
      while (!isReady()) await new Promise((resolve) => setTimeout(resolve, 15));
      if (gl.isContextLost()) return null;
      for (const { program } of Object.values(programs)) if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error([gl.getProgramInfoLog(program), ...(gl.getAttachedShaders(program) ?? []).map((shader) => gl.getShaderInfoLog(shader))].filter(Boolean).join("\n"));
      }
      return new TreeLight(gl, programs);
    } catch (error) {
      console.warn("no light in the passive tree:", String(error));
      return null;
    }
  }

  private constructor(gl: WebGL2RenderingContext, programs: Programs) {
    this.#gl = gl;
    this.#programs = programs;
    this.#lines = this.#array([2, 2, 4]);
    this.#sparks = this.#array([2, 2]);
    // Every passive is the same square in another place.
    const corners = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.#stars = this.#array([2, 4], 1);
    gl.bindVertexArray(this.#stars.array);
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.vertexAttribDivisor(2, 1);
    const dust = this.#array([1]);
    gl.bindBuffer(gl.ARRAY_BUFFER, dust.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from({ length: DUST }, (_, i) => i * 1.37 + 1), gl.STATIC_DRAW);
    this.#dust = dust.array;
    this.#nothing = gl.createVertexArray()!;
    this.#stone = this.#carve(programs.stone);
  }

  /** sizes: how many numbers each attribute has. from: the place of the first. */
  #array(sizes: number[], from = 0): { array: WebGLVertexArrayObject; buffer: WebGLBuffer } {
    const gl = this.#gl;
    const [array, buffer] = [gl.createVertexArray()!, gl.createBuffer()!];
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const stride = 4 * sizes.reduce((sum, size) => sum + size, 0);
    let offset = 0;
    sizes.forEach((size, i) => {
      gl.enableVertexAttribArray(from + i);
      gl.vertexAttribPointer(from + i, size, gl.FLOAT, false, stride, offset);
      offset += 4 * size;
    });
    return { array, buffer };
  }

  #picture(width: number, height: number, format: number = this.#gl.RGBA16F): Picture {
    const gl = this.#gl;
    const [texture, buffer] = [gl.createTexture()!, gl.createFramebuffer()!];
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error("framebuffer");
    return { texture, buffer, width, height };
  }

  #carve(program: Program): WebGLTexture {
    const gl = this.#gl;
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 10, gl.RGBA8, STONE, STONE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    const buffer = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.viewport(0, 0, STONE, STONE);
    gl.disable(gl.BLEND);
    gl.useProgram(program.program);
    gl.bindVertexArray(this.#nothing);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.deleteFramebuffer(buffer);
    gl.deleteProgram(program.program);
    gl.generateMipmap(gl.TEXTURE_2D);
    return texture;
  }

  /** What there is to light up, from now on. */
  set(scene: Scene, lines: LitLine[], stars: LitStar[]): void {
    const gl = this.#gl;
    const corners: number[] = [];
    const sparks: number[] = [];
    for (const { strand, kind, since } of lines) {
      const { curve: { r, from, to }, length } = strand;
      const pieces = r ? Math.max(2, Math.ceil(Math.abs(to - from) / 0.09)) : 1;
      let before: number[] | null = null;
      for (let i = 0; i <= pieces; i++) {
        const along = (length * i) / pieces;
        const [x, y] = pointOn(strand, along);
        const [[ax, ay], [bx, by]] = [pointOn(strand, Math.max(0, along - 1)), pointOn(strand, Math.min(length, along + 1))];
        const size = Math.hypot(bx - ax, by - ay) || 1;
        const side = (which: number) => [x, y, -(by - ay) / size, (bx - ax) / size, strand.from + along, which, kind, since];
        const now = [...side(-1), ...side(1)];
        if (before) corners.push(...before, ...now.slice(0, LINE_FLOATS), ...now.slice(0, LINE_FLOATS), ...before.slice(LINE_FLOATS), ...now.slice(LINE_FLOATS));
        before = now;
      }
      if (kind === LINES.lost) for (let along = 12; along < length; along += 34) sparks.push(...pointOn(strand, along), strand.from + along, sparks.length * 0.173 + 1);
    }
    const places = stars.flatMap(({ id, kind, at, since }) => {
      const dot = scene.dots.get(id);
      return dot ? [dot.x, dot.y, at, kind, SIZES[dot.kind], since] : [];
    });
    const fill = (buffer: WebGLBuffer, numbers: number[]) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(numbers), gl.DYNAMIC_DRAW);
    };
    fill(this.#lines.buffer, corners);
    fill(this.#stars.buffer, places);
    fill(this.#sparks.buffer, sparks);
    this.#counts = { lines: corners.length / LINE_FLOATS, stars: places.length / STAR_FLOATS, sparks: sparks.length / SPARK_FLOATS };
  }

  #resize(width: number, height: number): void {
    if (this.#light?.width === width && this.#light.height === height) return;
    const gl = this.#gl;
    for (const { texture, buffer } of [...(this.#light ? [this.#light] : []), ...this.#mips]) {
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(buffer);
    }
    this.#light = this.#picture(width, height);
    this.#mips = Array.from({ length: MIPS }, (_, i) => this.#picture(Math.max(2, width >> (i + 1)), Math.max(2, height >> (i + 1))));
  }

  draw({ camera, size, time, front, frontSpeed, burn, burnsSince, lostLength, rise }: Moment): void {
    const gl = this.#gl;
    const { width, height } = gl.canvas;
    if (gl.isContextLost() || width < 8 || height < 8) return;
    this.#resize(width, height);
    const [light, mips] = [this.#light!, this.#mips];
    const { line, star, spark, dust, down, up, last } = this.#programs;
    const start = ({ program, at }: Program) => {
      gl.useProgram(program);
      gl.uniform2f(at("uCenter"), camera.x, camera.y);
      gl.uniform2f(at("uSize"), size.width, size.height);
      gl.uniform1f(at("uZoom"), camera.zoom);
      gl.uniform1f(at("uTime"), time);
      gl.uniform1f(at("uFront"), Math.min(front, 1e7));
      gl.uniform1f(at("uFrontSpeed"), frontSpeed);
      gl.uniform1f(at("uBurn"), burn);
      gl.uniform1f(at("uSince"), burnsSince);
      gl.uniform1f(at("uLostLength"), lostLength);
    };
    const into = (picture: Picture | null) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, picture?.buffer ?? null);
      gl.viewport(0, 0, picture?.width ?? width, picture?.height ?? height);
    };
    const show = (place: number, texture: WebGLTexture) => {
      gl.activeTexture(gl.TEXTURE0 + place);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    };

    // ---- The light itself
    into(light);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    start(line);
    gl.uniform1f(line.at("uHalf"), HALF);
    gl.bindVertexArray(this.#lines.array);
    gl.drawArrays(gl.TRIANGLES, 0, this.#counts.lines);
    start(star);
    gl.bindVertexArray(this.#stars.array);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.#counts.stars);
    if (this.#counts.sparks > 0) {
      start(spark);
      gl.bindVertexArray(this.#sparks.array);
      gl.drawArrays(gl.POINTS, 0, this.#counts.sparks);
    }

    // ---- Spread out, further with every step, and brought together again
    gl.bindVertexArray(this.#nothing);
    gl.disable(gl.BLEND);
    gl.useProgram(down.program);
    let from = light;
    for (const to of mips) {
      into(to);
      show(0, from.texture);
      gl.uniform2f(down.at("uStep"), 1 / from.width, 1 / from.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      from = to;
    }
    gl.enable(gl.BLEND);
    gl.useProgram(up.program);
    for (let i = MIPS - 2; i >= 0; i--) {
      into(mips[i]);
      show(0, mips[i + 1].texture);
      gl.uniform2f(up.at("uStep"), 1 / mips[i + 1].width, 1 / mips[i + 1].height);
      gl.uniform1f(up.at("uStrength"), 0.66);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // ---- On the screen
    gl.disable(gl.BLEND);
    into(null);
    start(last);
    const wide = mips[2];
    for (const [place, name, texture] of [[0, "uLight", light.texture], [1, "uBloom", mips[0].texture], [2, "uWide", wide.texture], [3, "uStone", this.#stone]] as const) {
      show(place, texture);
      gl.uniform1i(last.at(name), place);
    }
    gl.uniform2f(last.at("uWideStep"), 1 / wide.width, 1 / wide.height);
    gl.uniform1f(last.at("uRise"), rise);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
    start(dust);
    gl.uniform1i(dust.at("uWide"), 2);
    gl.uniform2f(dust.at("uShift"), camera.x * camera.zoom, camera.y * camera.zoom);
    gl.bindVertexArray(this.#dust);
    gl.drawArrays(gl.POINTS, 0, DUST);
  }

  /** Gives everything back to the graphics card. */
  dispose(): void {
    this.#gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
