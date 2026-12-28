// Everything that moves in the passive tree. Drawn above it on a picture of its own, so that the tree itself stays as it is.
import { type Camera, type Size, SIZES, toScreen } from "./camera.ts";
import { glow, LIGHTS, type Scene } from "./draw.ts";
import { lightsOn, pointOn, type Strand } from "./flow.ts";

export type Glow = {
  camera: Camera;
  size: Size;
  /** In milliseconds. */
  time: number;
  own: Strand[];
  /** The way that is still to come. */
  ahead: Strand[];
  /** The notables that the character has. */
  notables: number[];
  /** What is given back, and since when it burns. */
  dropped: ReadonlySet<number>;
  burningSince: number;
  /** Passives that lit up just now, and when. */
  lit: ReadonlyMap<number, number>;
  /** What is being tried now. */
  trying: number[];
};

/** speed: in units of the tree for each second. gap: between two lights. tail: how many pieces follow each light. */
const OWN = { speed: 520, gap: 1700, tail: 10, size: 74, strength: 0.6 };
const AHEAD = { speed: 1150, gap: 900, tail: 8, size: 92, strength: 0.85 };
const [TAIL_STEP, FLARE, RING] = [30, 1100, 650];

let lights: Record<"own" | "pale" | "ember", HTMLCanvasElement> | undefined;

/** A number from 0 to 1 that is always the same for this passive. */
const chance = (id: number, more = 0) => {
  const x = Math.sin(id * 12.9898 + more * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export function drawGlow(context: CanvasRenderingContext2D, { dots }: Scene, look: Glow): void {
  lights ??= { own: glow(LIGHTS.own), pale: glow("#ffe9b0"), ember: glow(LIGHTS.lost) };
  const { camera, size: { width, height }, time, own, ahead, notables, dropped, burningSince, lit, trying } = look;
  const { zoom } = camera;
  context.globalAlpha = 1;
  context.globalCompositeOperation = "source-over";
  context.clearRect(0, 0, width, height);
  context.globalCompositeOperation = "lighter";
  const shine = (light: HTMLCanvasElement, x: number, y: number, radius: number, alpha: number) => {
    const [left, top] = toScreen(camera, look.size, x, y);
    if (alpha <= 0.01 || left < -radius || top < -radius || left > width + radius || top > height + radius) return;
    context.globalAlpha = Math.min(1, alpha);
    context.drawImage(light, left - radius, top - radius, 2 * radius, 2 * radius);
  };
  const run = (strands: Strand[], { speed, gap, tail, size, strength }: typeof OWN) => {
    // From very far the pieces of a tail are in the same place.
    const step = Math.max(TAIL_STEP, 2.2 / zoom);
    for (let piece = 0; piece < tail; piece++) {
      const rest = 1 - piece / tail;
      for (const strand of strands) for (const at of lightsOn(strand, (time / 1000) * speed - piece * step, gap))
        shine(piece === 0 ? lights!.pale : lights!.own, ...pointOn(strand, at), (size * zoom + 3.5) * (0.45 + 0.55 * rest), strength * rest ** 1.6);
    }
  };
  run(own, OWN);
  run(ahead, AHEAD);

  for (const id of notables) {
    const dot = dots.get(id);
    if (dot) shine(lights.own, dot.x, dot.y, 250 * zoom + 6, 0.2 + 0.17 * Math.sin(time / 900 + 6.3 * chance(id)));
  }
  // Every one blinks at its own moment, so that it looks like looking around.
  for (const id of trying) {
    const dot = dots.get(id);
    if (dot) shine(lights.pale, dot.x, dot.y, 210 * zoom + 10, Math.max(0, Math.sin(time / 150 + 6.3 * chance(id))) ** 1.5);
  }

  const flare = Math.max(0, 1 - (time - burningSince) / FLARE);
  for (const id of dropped) {
    const dot = dots.get(id);
    if (!dot) continue;
    const flicker = 0.75 + 0.25 * Math.sin(time / (90 + 60 * chance(id)) + 6.3 * chance(id, 1));
    shine(lights.ember, dot.x, dot.y, (170 + 200 * flare) * zoom + 8, (0.42 + 0.58 * flare) * flicker);
    // Sparks that come off and go up, again and again but fewer after the first moment.
    for (let spark = 0; spark < 3; spark++) {
      const life = (time / (900 + 700 * chance(id, spark + 2)) + chance(id, spark + 5)) % 1;
      const x = dot.x + (chance(id, spark + 8) - 0.5) * 130 + 40 * Math.sin(life * 7 + spark);
      shine(lights.ember, x, dot.y - life * 260, 26 * zoom + 2.5, (1 - life) * (0.35 + 0.65 * flare));
    }
  }

  for (const [id, since] of lit) {
    const [dot, age] = [dots.get(id), (time - since) / RING];
    if (!dot || age < 0 || age >= 1) continue;
    const radius = Math.max(5, SIZES[dot.kind] * zoom);
    shine(lights.pale, dot.x, dot.y, radius * 4.5, (1 - age) ** 2);
    context.globalAlpha = (1 - age) ** 1.5;
    context.strokeStyle = "#ffe9b0";
    context.lineWidth = Math.max(1, 9 * zoom * (1 - age));
    context.beginPath();
    context.arc(...toScreen(camera, look.size, dot.x, dot.y), radius * (1.1 + 2.4 * age), 0, 7);
    context.stroke();
  }
  context.globalAlpha = 1;
}
