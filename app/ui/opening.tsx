// The opening: the passive tree, carved in stone. Its light follows what is really ready, and never runs ahead. Then the
// name of the character rises from the stone and becomes the title of the column.
import { useEffect, useRef } from "preact/hooks";
import type { View } from "../core/types.ts";
import dark from "./assets/gelap.webp";
import dim from "./assets/redup.webp";
import lit from "./assets/terang.webp";
import when from "./assets/urut.webp";
import { isCalm, play, wait } from "./motion.tsx";
import { makeSparks } from "./sparks.ts";
import { advance, drawStill, invert, type Light, makeTree, multiply, NAME_FONT, type Pictures, type Stage, throughCorners, type Tree } from "./tree.ts";

/** What is on the stone when there is no character yet. */
const APP_NAME = "Asisten PoE2";
/** From the moment that everything is ready: the name lights up, and rises. Together at most a second. */
const LIGHTING = 280;
const RISING = 540;
/** Milliseconds between two pictures while the engine is starting: more of them would slow it down. */
const PACE = 33;

type OpeningProps = {
  /** null until the rest of the app has answered. */
  view: View | null;
  /** The screen behind it comes into sight. */
  onReveal: () => void;
  onDone: () => void;
};

export function Opening({ view, onReveal, onDone }: OpeningProps) {
  const root = useRef<HTMLDivElement>(null);
  const show = useRef<Show | null>(null);
  const stage: Stage = view?.isReady ? 2 : view?.pob.kind === "ok" ? 1 : 0;
  const isKnown = view !== null;
  const name = useRef("");
  if (!name.current && view) name.current = view.activeName ?? APP_NAME;

  useEffect(() => {
    if (!isKnown) return;
    try {
      show.current = makeShow(root.current!, name.current);
    } catch {
      // It is only for the eye: the app opens without it.
    }
    return () => show.current?.stop();
  }, [isKnown]);

  useEffect(() => {
    if (!isKnown) return;
    show.current?.reach(stage);
    if (stage < 2) return;
    let isOver = false;
    const end = () => {
      if (isOver) return;
      isOver = true;
      removeEventListener("keydown", end);
      removeEventListener("pointerdown", end);
      show.current?.stop();
      onReveal();
      onDone();
    };
    // Whoever does not want to wait for it.
    addEventListener("keydown", end);
    addEventListener("pointerdown", end);
    void Promise.resolve(show.current?.finish(onReveal)).then(end, end);
  }, [stage, isKnown]);

  return (
    <div class="opening" ref={root}>
      <div class="scene"><canvas /></div>
      <canvas class="sparks" />
      <p class="plain-name" aria-hidden="true" />
      <div class="risen" aria-hidden="true"><b class="gilt" /><b class="plain" /></div>
      <p class="state" role="status">{stage === 2 ? "Siap" : view?.busy ?? "Membuka…"}</p>
    </div>
  );
}

type Show = ReturnType<typeof makeShow>;

/** Everything that moves in the opening. root.dataset says what it shows, for the tests. */
function makeShow(root: HTMLDivElement, name: string) {
  const find = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const [scene, canvas] = [find(".scene"), find<HTMLCanvasElement>(".scene canvas")];
  const sparks = makeSparks(find<HTMLCanvasElement>(".sparks"));
  const light: Light = { tree: -0.06, name: -0.05 };
  const began = performance.now();
  let stage: Stage = 0;
  let isReady = false;
  let tree: Tree | null = null;
  let frame = 0;
  let pause = 0;
  let trail = 0;
  let isStopped = false;
  let hiddenTitle: HTMLElement | null = null;
  root.dataset.name = name;

  /** A still picture, with the name as ordinary text. */
  const keepStill = (picture?: ImageBitmap) => {
    tree = null;
    halt();
    sparks.rise(null);
    if (picture) drawStill(canvas, picture);
    find(".plain-name").textContent = name;
    root.dataset.tree = "still";
  };
  const prepare = async () => {
    const [pictures] = await Promise.all([readPictures(), document.fonts.load(`800 100px ${NAME_FONT}`, name)]);
    if (isStopped) return;
    tree = makeTree(canvas, pictures, name);
    if (!tree) keepStill(pictures.lit);
    for (const picture of Object.values(pictures)) picture.close();
    if (!tree) return;
    canvas.addEventListener("webglcontextlost", () => void (isStopped || keepStill()));
    root.dataset.tree = "lit";
    root.dataset.width = tree.letters.width.toFixed(3);
    last = performance.now();
    draw(last);
    sparks.rise(() => {
      if (light.tree < 0.1) return null;
      const [angle, far] = [Math.random() * Math.PI * 2, 0.7 + Math.random() * 0.75];
      return onScreen(0.5 + Math.cos(angle) * far, 0.5 + Math.sin(angle) * far * 1.9);
    });
  };
  let last = 0;
  const draw = (now: number) => {
    const calm = isCalm();
    const clock = (now - began) / 1000;
    advance(light, stage, calm ? 9 : Math.max(0, now - last) / 1000);
    last = now;
    // Two candles that do not know of each other.
    const flick = 0.42 + 0.3 * Math.sin(clock * 7.3) * Math.sin(clock * 2.9 + 1) + 0.22 * Math.sin(clock * 17.1 + 2) * Math.sin(clock * 1.3);
    scene.style.transform = calm ? "" : `scale(${zoom()})`;
    tree!.draw({ ...light, front: calm ? 0 : 1, flick: calm ? 0.3 : flick, clock: calm ? 0 : clock });
    sparks.draw(now);
    if (calm) return;
    if (isReady) frame = requestAnimationFrame(draw);
    else pause = window.setTimeout(() => void (frame = requestAnimationFrame(draw)), PACE);
  };
  const halt = () => {
    clearTimeout(pause);
    cancelAnimationFrame(frame);
  };
  /** The camera comes a little closer. */
  const zoom = () => (isCalm() ? 1 : 1 + 0.045 * (1 - Math.exp((began - performance.now()) / 2600)));
  /** From the place of the name (0 to 1) to the window, with that camera. */
  const onScreen = (u: number, v: number): [number, number] => {
    const [x, y] = tree!.place(u, v);
    const [k, cx, cy] = [zoom(), root.clientWidth / 2, root.clientHeight * 0.48];
    return [cx + (x - cx) * k, cy + (y - cy) * k];
  };

  /** The name comes off the stone, towards the player, and lands on this title. */
  const rise = async (title: HTMLElement) => {
    const { width, height } = tree!.letters;
    const [label, gilt, plain] = [find(".risen"), find(".gilt"), find(".plain")];
    gilt.textContent = plain.textContent = name;
    const [left, right, top, bottom] = [0.5 - width / 2, 0.5 + width / 2, 0.5 - height / 2, 0.5 + height / 2];

    // On the stone: the letters of the label exactly over the carved ones.
    const context = document.createElement("canvas").getContext("2d")!;
    context.font = `800 ${LABEL}px ${NAME_FONT}`;
    const box = context.measureText(name);
    const base = (LABEL - box.fontBoundingBoxAscent - box.fontBoundingBoxDescent) / 2 + box.fontBoundingBoxAscent;
    const [ceiling, floor] = [base - box.actualBoundingBoxAscent, base + box.actualBoundingBoxDescent];
    const stone = throughCorners([onScreen(left, top), onScreen(right, top), onScreen(right, bottom), onScreen(left, bottom)]);
    const letters = throughCorners([[0, ceiling], [box.width, ceiling], [box.width, floor], [0, floor]]);
    const start = toCss(multiply(stone, invert(letters)));
    // In front of the player, straight.
    const [cx, cy] = onScreen(0.5, 0.5);
    const large = (1.12 * (onScreen(right, 0.5)[0] - onScreen(left, 0.5)[0])) / box.width;
    const near = flat(large, cx - (large * box.width) / 2, cy - root.clientHeight * 0.06 - (LABEL / 2) * large);
    // On the title.
    const range = document.createRange();
    range.selectNodeContents(title);
    const { fontSize, lineHeight } = getComputedStyle(title);
    const small = parseFloat(fontSize) / LABEL;
    const goal = flat(small, range.getBoundingClientRect().left, title.getBoundingClientRect().top + (parseFloat(lineHeight) - LABEL * small) / 2);

    title.style.visibility = "hidden";
    hiddenTitle = title;
    label.style.opacity = "1";
    light.name = -0.05;
    stage = 1;
    trail = window.setInterval(() => {
      const { left, top, width, height } = label.getBoundingClientRect();
      sparks.burst(() => [left + Math.random() * width, top + (0.3 + Math.random() * 0.5) * height], 4, 34);
    }, 26);
    void play(gilt, [{ opacity: 1 }, { opacity: 1, offset: 0.62 }, { opacity: 0 }], RISING, { fill: "both", easing: "linear" });
    void play(plain, [{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }], RISING, { fill: "both", easing: "linear" });
    fade();
    await play(label, [
      { transform: start, easing: "cubic-bezier(.2,.7,.3,1)" }, { transform: near, offset: 0.34, easing: "cubic-bezier(.65,0,.15,1)" }, { transform: goal },
    ], RISING, { fill: "both", easing: "linear" });
  };
  /** Everything but the name makes way for the screen behind it. */
  const fade = () => Promise.all([
    play(scene, [{ opacity: 1 }, { opacity: 1, offset: 0.28 }, { opacity: 0 }], RISING, { fill: "both", easing: "linear" }),
    play(root, [{ backgroundColor: "#0b0a0c" }, { backgroundColor: "#0b0a0c", offset: 0.28 }, { backgroundColor: "#0b0a0c00" }], RISING, { fill: "both", easing: "linear" }),
    play(find(".state"), [{ opacity: 1 }, { opacity: 0 }], 200, { fill: "both" }),
    play(find(".plain-name"), [{ opacity: 1 }, { opacity: 0 }], RISING / 2, { fill: "both" }),
  ]);

  const ready = prepare().catch(() => void (isStopped || keepStill()));
  return {
    reach(next: Stage) {
      stage = next;
      isReady = next === 2;
      if (tree && isCalm()) draw(performance.now());
    },
    /** Resolves when the screen behind it can be used. A window that nobody sees does not wait for its pictures. */
    async finish(onReveal: () => void) {
      await Promise.race([ready, wait(LIGHTING)]);
      if (isCalm() || document.hidden || isStopped) return;
      if (tree) {
        const { width, height } = tree.letters;
        await wait(LIGHTING * 0.55);
        if (tree && !isStopped) sparks.burst(() => onScreen(0.5 + (Math.random() - 0.5) * width, 0.5 + (Math.random() - 0.5) * height), 44, 70);
        await wait(LIGHTING * 0.45);
        if (isStopped) return;
      }
      sparks.rise(null);
      // By then there is something to see.
      setTimeout(onReveal, RISING * 0.45);
      const title = document.querySelector<HTMLElement>(".side .who");
      await Promise.race([tree && title ? rise(title) : fade(), wait(RISING + 150)]);
    },
    stop() {
      if (isStopped) return;
      isStopped = true;
      halt();
      clearInterval(trail);
      if (hiddenTitle) hiddenTitle.style.visibility = "";
      tree?.close();
    },
  };
}

async function readPictures(): Promise<Pictures> {
  const [a, b, c, d] = await Promise.all([dark, lit, dim, when].map((bytes) => createImageBitmap(new Blob([bytes]), { colorSpaceConversion: "none" })));
  return { dark: a, lit: b, dim: c, when: d };
}

/** The size of the letters in .risen, before it is made larger or smaller. */
const LABEL = 100;
const flat = (scale: number, x: number, y: number) => toCss([scale, 0, x, 0, scale, y, 0, 0, 1]);
const toCss = (m: number[]) => {
  const [a, b, c, d, e, f, g, h] = m.map((v) => v / m[8]);
  return `matrix3d(${[a, d, 0, g, b, e, 0, h, 0, 0, 1, 0, c, f, 0, 1].join()})`;
};
