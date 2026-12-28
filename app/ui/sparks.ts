// Gold dust: it rises from the tree, and flies from the name when that lights up.
import { isCalm } from "./motion.tsx";
import { fitCanvas } from "./tree.ts";

type Point = readonly [number, number];
type Spark = { x: number; y: number; vx: number; vy: number; /** How it falls. */ weight: number; left: number; life: number; size: number; bright: number; phase: number };

const PER_SECOND = 26;
/** Never more at the same time. */
const MOST = 170;

export function makeSparks(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d");
  let all: Spark[] = [];
  let source: (() => Point | null) | null = null;
  let frame = 0;
  let last = 0;

  const add = ([x, y]: Point, up: number, more: Partial<Spark> = {}) => {
    const life = 1.2 + Math.random() * 2;
    all.push({ x, y, vx: (Math.random() - 0.5) * 16, vy: -up * (0.4 + Math.random()), weight: -5, left: life, life, size: 0.6 + Math.random() * 1.2, bright: 0.4 + Math.random() * 0.6, phase: Math.random() * 9, ...more });
  };
  const dot = (context: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) => {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, size, 0, 7);
    context.fill();
  };
  const step = (now: number) => {
    if (!context) return;
    const seconds = Math.min(1, (now - last) / 1000);
    last = now;
    const k = fitCanvas(canvas);
    context.setTransform(k, 0, 0, k, 0, 0);
    context.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    const from = Math.random() < seconds * PER_SECOND ? source?.() : null;
    if (from) add(from, 26);
    all = all.filter((spark) => (spark.left -= seconds) > 0);
    frame = source || all.length ? requestAnimationFrame(step) : 0;
    context.globalCompositeOperation = "lighter";
    for (const spark of all) {
      spark.vy += spark.weight * seconds;
      spark.vx = (spark.vx + Math.sin(now / 700 + spark.phase) * 9 * seconds) * (1 - 0.8 * seconds);
      spark.x += spark.vx * seconds;
      spark.y += spark.vy * seconds;
      const young = spark.left / spark.life;
      const light = Math.sin(Math.PI * Math.min(1, young * 1.02)) ** 0.7 * spark.bright;
      dot(context, spark.x, spark.y, spark.size, `rgba(255, ${Math.round(150 + 85 * young)}, ${Math.round(50 + 110 * young)}, ${light})`);
      dot(context, spark.x, spark.y, spark.size * 4, `rgba(255, 150, 40, ${light * 0.16})`);
    }
  };
  const go = () => {
    if (frame || !context) return;
    last = performance.now();
    frame = requestAnimationFrame(step);
  };

  return {
    /** Dust keeps rising from here. null: it stops, and what flies goes out by itself. */
    rise(from: (() => Point | null) | null) {
      source = isCalm() ? null : from;
      if (source) go();
    },
    burst(from: () => Point, count: number, force: number) {
      // Pictures that come late would only pile up more of them.
      if (isCalm() || all.length > MOST || (frame && performance.now() - last > 120)) return;
      for (let i = 0; i < count; i++) {
        const life = 0.45 + Math.random() * 0.9;
        add(from(), force, { vx: (Math.random() - 0.5) * 16 * (force / 26), weight: 60, life, left: life, size: 0.7 + Math.random() * 1.4 });
      }
      go();
    },
    stop() {
      cancelAnimationFrame(frame);
      source = null;
      all = [];
    },
  };
}
