// The passive tree on the screen: moves with the mouse, the wheel, the keys and its buttons.
import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useMemo, useRef } from "preact/hooks";
import type { PassiveTree, PassiveWorth, RouteStep } from "../../core/types.ts";
import { isCalm, watchCalm } from "../motion.tsx";
import { boxOf, type Camera, clampCamera, fit, nearest, type Size, toTree, zoomAt } from "./camera.ts";
import { drawTree, makeScene } from "./draw.ts";
import { makeFlow } from "./flow.ts";
import { LINES, type LitLine, type LitStar, STARS, TreeLight } from "./light.ts";

type TreeViewProps = {
  /** Whose tree it is: another character starts at its own place. */
  owner: string;
  tree: PassiveTree;
  worth: PassiveWorth[];
  /** What is still to come of the plan. number: of the step. */
  route: (Pick<RouteStep, "id" | "nodes"> & { number: number })[];
  /** What is given back for it. */
  dropped?: ReadonlySet<number>;
  /** What the search for a better tree is trying now. */
  trying?: number[];
  matches: ReadonlySet<number> | null;
  selected: number | null;
  onSelect: (id: number | null) => void;
  /** Where to look now. Another object means: go there. */
  goal: { ids: number[] } | null;
  children?: ComponentChildren;
};

const [FLIGHT, STEP_KEY] = [380, 90];
/** In milliseconds: the least between two pictures of the light. A fast screen shows every second one, and every third while nothing happens. */
const [PAUSE, CALM_PAUSE] = [12.5, 19.5];
/** In seconds: how long it takes to burn, when the new way begins, and how long that takes at least and at most. */
const [BURNS, WAITS, QUICKEST, SLOWEST] = [1.5, 1, 0.8, 2.4];
/** How far the light comes on a new way in a second. */
const PACE = 1300;
/** In seconds: how long something that is being tried can be seen, as the shader has it. */
const GHOST = 1.25;
/** How many of those begin at the same time. */
const MOST_GHOSTS = 16;
const NONE: ReadonlySet<number> = new Set();
const NOTHING: number[] = [];
/** The search is above, and the buttons and what the colours mean below. */
const AROUND = { side: 60, top: 66, bottom: 106 };
/** Where the player looked, for when they come back from another screen. */
let remembered: { owner: string; camera: Camera } | null = null;

export function TreeView({ owner, tree, worth, route, dropped = NONE, trying = NOTHING, matches, selected, onSelect, goal, children }: TreeViewProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const above = useRef<HTMLCanvasElement>(null);
  const scene = useMemo(() => makeScene(tree), [tree]);
  const now = useRef({ camera: null as Camera | null, size: { width: 0, height: 0 } as Size, hovered: null as number | null, frame: 0, isMoved: false, isAwake: false });
  const taken = useMemo(() => new Set(tree.taken.map(({ id }) => id)), [tree]);
  const lights = useMemo(() => new Map(worth.map((one) => [one.id, one])), [worth]);
  const order = useMemo(() => route.flatMap(({ id, nodes, number }) => nodes.map((node) => [node, node === id ? number : null] as const)), [route]);

  // ---- The light: what it runs through, and since when
  const light = useRef<TreeLight | null>(null);
  /** The same, also while the player does not want anything to move. */
  const card = useRef<TreeLight | null>(null);
  /** When it came, in seconds: it does not jump in. */
  const rose = useRef(0);
  const born = useRef(performance.now());
  const clock = () => (performance.now() - born.current) / 1000;
  const starts = useMemo(() => [tree.start, ...(tree.ascendancyStart === null ? [] : [tree.ascendancyStart])], [tree]);
  const kept = useMemo(() => new Set([...taken].filter((id) => !dropped.has(id))), [taken, dropped]);
  const flows = useMemo(() => ({
    own: makeFlow(scene.curves, starts, kept),
    ahead: makeFlow(scene.curves, [...starts, ...kept], new Set(order.map(([id]) => id))),
    lost: makeFlow(scene.curves, [...starts, ...kept], dropped),
  }), [scene, kept, order]);
  /** When the last change began, in seconds, and what it was. */
  const change = useRef({ at: -100, key: "", from: 0, ids: new Set<number>() });
  /** How far the light has come now. Without a light, or while nobody looks, everything is there at once. */
  const progress = () => {
    const { ahead } = flows;
    const speed = ahead.length / Math.min(SLOWEST, Math.max(QUICKEST, ahead.length / PACE)) || PACE;
    const since = clock() - change.current.at;
    const isMoving = now.current.isAwake && light.current !== null;
    return { speed, since, front: isMoving ? change.current.from + (since - (dropped.size > 0 ? WAITS : 0)) * speed : 1e6, burn: isMoving ? Math.min(1, Math.max(0, since / BURNS)) : 1 };
  };
  /** What of it the tree itself shows by now. */
  const shownBy = ({ front, burn }: { front: number; burn: number }) => ({
    route: order.filter(([id]) => (flows.ahead.reach.get(id) ?? 0) <= front),
    lost: [...dropped].filter((id) => 1 - (flows.lost.reach.get(id) ?? 0) / Math.max(1, flows.lost.length) <= burn * 1.35),
  });
  const drawn = useRef("");

  const draw = () => {
    const { camera, size, hovered } = now.current;
    const element = canvas.current;
    if (!camera || !element || size.width === 0) return;
    const { route: lit, lost } = shownBy(progress());
    drawn.current = `${lit.length} ${lost.length}`;
    drawTree(element.getContext("2d")!, scene, {
      camera, size, ratio: devicePixelRatio, taken, worth: lights, dropped: new Set(lost), matches, selected, hovered, route: new Map(lit), hasLight: light.current !== null,
    });
    shine.current();
    // For the tests, and for nobody else.
    element.dataset.view = [camera.x, camera.y, camera.zoom].join();
  };
  const latest = useRef(draw);
  latest.current = draw;
  /** What is being tried, and since when: one after the other, so that it looks like looking around. */
  const ghosts = useRef(new Map<number, number>());
  const arrange = () => {
    if (!light.current) return;
    const time = clock();
    for (const [id, since] of ghosts.current) if (time - since > GHOST) ghosts.current.delete(id);
    // Some of them, from all over the tree.
    const every = Math.max(1, trying.length / MOST_GHOSTS);
    for (let i = 0; i < trying.length; i += every) {
      const id = trying[Math.floor(i)];
      if (time - (ghosts.current.get(id) ?? -100) > 0.8) ghosts.current.set(id, time + 0.4 * ((i * 0.618) % 1));
    }
    const passing = makeFlow(scene.curves, [...starts, ...kept], new Set(ghosts.current.keys()));
    const [lines, stars]: [LitLine[], LitStar[]] = [[], []];
    for (const strand of flows.own.strands) lines.push({ strand, kind: LINES.own, since: 0 });
    for (const strand of flows.ahead.strands) lines.push({ strand, kind: LINES.ahead, since: 0 });
    for (const strand of flows.lost.strands) lines.push({ strand, kind: LINES.lost, since: 0 });
    for (const strand of passing.strands) lines.push({ strand, kind: LINES.trying, since: Math.max(ghosts.current.get(strand.curve.p.id) ?? 0, ghosts.current.get(strand.curve.q.id) ?? 0) });
    for (const [id, at] of flows.own.reach) stars.push({ id, kind: scene.dots.get(id)?.kind === "Normal" ? STARS.own : STARS.notable, at, since: (id * 0.618) % 1 });
    for (const [id] of order) stars.push({ id, kind: STARS.ahead, at: flows.ahead.reach.get(id) ?? 0, since: (id * 0.618) % 1 });
    for (const id of dropped) stars.push({ id, kind: STARS.lost, at: flows.lost.reach.get(id) ?? 0, since: (id * 0.618) % 1 });
    for (const [id, since] of ghosts.current) stars.push({ id, kind: STARS.trying, at: id % 97, since });
    const isLit = new Set([...kept, ...order.map(([id]) => id)]);
    if (!matches) for (const { id, dps, toughness } of worth) if (!isLit.has(id)) {
      const isDamage = (dps ?? 0) >= toughness;
      stars.push({ id, kind: isDamage ? STARS.damage : STARS.survival, at: id % 7, since: 0.3 + 0.8 * Math.min(1, Math.max(dps ?? 0, toughness) / 22) });
    }
    light.current.set(scene, lines, stars);
  };
  const shine = useRef(() => {});
  shine.current = () => {
    const { camera, size } = now.current;
    if (!camera || !light.current || size.width === 0) return;
    const { front, speed, burn, since } = progress();
    light.current.draw({ camera, size, time: clock(), front, frontSpeed: speed, burn, burnsSince: since, lostLength: flows.lost.length, rise: Math.min(1, Math.max(0, (clock() - rose.current) / 0.9)) ** 2 });
    above.current!.dataset.pictures = String(Number(above.current!.dataset.pictures ?? 0) + 1);
  };
  const isQuiet = useRef<() => boolean>(() => true);
  isQuiet.current = () => trying.length === 0 && clock() - change.current.at > 6;
  const step = useRef(() => {});
  step.current = () => {
    const { route: lit, lost } = shownBy(progress());
    // The tree itself only changes when the light has reached another passive.
    if (drawn.current !== `${lit.length} ${lost.length}`) latest.current();
    else shine.current();
  };
  // Only while the player looks at this window: next to the game nothing may cost anything.
  useLayoutEffect(() => {
    const element = above.current!;
    let [frame, last, before] = [0, 0, 0];
    const run = (time: number) => {
      frame = requestAnimationFrame(run);
      const isFast = time - before < 10;
      before = time;
      if (time - last < (isFast && isQuiet.current() ? CALM_PAUSE : PAUSE)) return;
      last = time;
      step.current();
    };
    const check = () => {
      const isAwake = light.current !== null && document.hasFocus() && !document.hidden;
      if (isAwake === now.current.isAwake) return;
      now.current.isAwake = isAwake;
      if (isAwake) frame = requestAnimationFrame(run);
      else cancelAnimationFrame(frame);
    };
    let isGone = false;
    let making: Promise<void> | null = null;
    const show = () => {
      if (isGone) return;
      if (light.current === null) rose.current = clock();
      light.current = isCalm() ? null : card.current;
      element.hidden = light.current === null;
      latestArrange.current();
      check();
      redraw();
    };
    const begin = () => {
      show();
      if (isCalm() || card.current || making) return;
      making = TreeLight.make(element).then((made) => {
        making = null;
        if (isGone) made?.dispose();
        else card.current = made;
        show();
      });
    };
    // The graphics card can take everything back, for example when the computer has slept.
    const lose = (event: Event) => {
      event.preventDefault();
      card.current = null;
      show();
    };
    begin();
    element.addEventListener("webglcontextlost", lose);
    element.addEventListener("webglcontextrestored", begin);
    window.addEventListener("focus", check);
    window.addEventListener("blur", check);
    document.addEventListener("visibilitychange", check);
    const stopWatching = watchCalm(begin);
    return () => {
      isGone = true;
      stopWatching();
      cancelAnimationFrame(frame);
      element.removeEventListener("webglcontextlost", lose);
      element.removeEventListener("webglcontextrestored", begin);
      window.removeEventListener("focus", check);
      window.removeEventListener("blur", check);
      document.removeEventListener("visibilitychange", check);
      now.current.isAwake = false;
      card.current?.dispose();
      light.current = card.current = null;
    };
  }, []);
  const latestArrange = useRef(arrange);
  latestArrange.current = arrange;
  useEffect(arrange, [flows, trying, worth, matches]);

  /** At most once for each picture of the screen. */
  const redraw = () => {
    now.current.frame ||= requestAnimationFrame(() => {
      now.current.frame = 0;
      latest.current();
    });
  };
  const move = (camera: Camera) => {
    now.current.camera = clampCamera(camera, now.current.size, scene.box);
    remembered = { owner, camera: now.current.camera };
    redraw();
  };
  /** Calls `step` with 0 to 1 while the time runs. Returns what stops it. */
  const animate = (ms: number, step: (part: number) => void) => {
    if (isCalm()) {
      step(1);
      return () => {};
    }
    const start = performance.now();
    let frame = 0;
    const run = () => {
      const part = Math.min(1, (performance.now() - start) / ms);
      step(1 - (1 - part) ** 3);
      if (part < 1) frame = requestAnimationFrame(run);
    };
    run();
    return () => cancelAnimationFrame(frame);
  };
  const stopFlight = useRef(() => {});
  const fly = (to: Camera) => {
    stopFlight.current();
    const from = now.current.camera!;
    const target = clampCamera(to, now.current.size, scene.box);
    stopFlight.current = animate(FLIGHT, (part) => move({
      x: from.x + (target.x - from.x) * part, y: from.y + (target.y - from.y) * part, zoom: from.zoom * (target.zoom / from.zoom) ** part,
    }));
  };
  const placesOf = (ids: Iterable<number>) => [...ids].flatMap((id) => scene.dots.get(id) ?? []);
  /** The character, with the way that it goes. */
  const home = () => fit(boxOf(placesOf([tree.start, ...taken, ...order.map(([id]) => id)]))!, now.current.size, AROUND);

  useLayoutEffect(() => {
    const element = canvas.current!;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = element;
      if (width === 0 || height === 0) return;
      now.current.size = { width, height };
      element.width = Math.round(width * devicePixelRatio);
      element.height = Math.round(height * devicePixelRatio);
      // Thin lines need every pixel, but not more than that.
      const density = Math.min(1.5, devicePixelRatio);
      Object.assign(above.current!, { width: Math.round(width * density), height: Math.round(height * density) });
      if (!now.current.camera && remembered?.owner === owner) Object.assign(now.current, { camera: remembered.camera, isMoved: true });
      now.current.camera = clampCamera(now.current.camera ?? home(), now.current.size, scene.box);
      latest.current(); // At once: a canvas is empty after it got another size.
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    void document.fonts.ready.then(redraw);
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      stopFlight.current();
      now.current.isMoved = true;
      move(zoomAt(now.current.camera!, now.current.size, event.offsetX, event.offsetY, Math.exp(-event.deltaY * 0.0016)));
    };
    // Not through Preact: the page would scroll along.
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      observer.disconnect();
      element.removeEventListener("wheel", onWheel);
      stopFlight.current();
      cancelAnimationFrame(now.current.frame);
      now.current.frame = 0;
    };
  }, [owner, scene]);

  useEffect(redraw, [scene, lights, matches, selected, dropped]);
  // Until the player has looked elsewhere, all of the way is in sight.
  useEffect(() => {
    if (!now.current.isMoved && now.current.camera && order.length > 0) fly(home());
  }, [order.map(([id]) => id).join()]);
  // A new way lights up from the character on. When it comes in the place of something else, that burns first.
  useLayoutEffect(() => {
    const key = order.map(([id]) => id).join() + [...dropped].join();
    if (key === change.current.key) return;
    // When a way only grows, the light goes on from where it was. When it gets shorter, nothing has to light up.
    const [ids, had] = [new Set(order.map(([id]) => id)), change.current.ids];
    const added = [...ids].filter((id) => !had.has(id));
    const isGrowth = had.size > 0 && dropped.size === 0 && [...had].every((id) => ids.has(id));
    const from = added.length === 0 ? 1e6 : isGrowth ? Math.max(0, Math.min(...added.map((id) => flows.ahead.reach.get(id) ?? 0)) - 160) : 0;
    change.current = { at: clock(), key, from, ids };
    redraw();
  }, [order, dropped]);
  useEffect(() => {
    const places = goal && now.current.camera ? boxOf(placesOf(goal.ids)) : null;
    if (!places) return;
    // One passive only comes to the middle; a way is shown as a whole.
    now.current.isMoved = goal!.ids.length === 1;
    if (goal!.ids.length === 1) fly({ x: places.left, y: places.top, zoom: Math.max(0.16, now.current.camera!.zoom) });
    else fly(home());
  }, [goal]);

  const press = useRef<{ x: number; y: number; camera: Camera; isDrag: boolean } | null>(null);
  const find = (event: { offsetX: number; offsetY: number }) => {
    const { camera, size } = now.current;
    return nearest(scene.dots.values(), ...toTree(camera!, size, event.offsetX, event.offsetY), camera!.zoom)?.id ?? null;
  };
  const zoom = (factor: number) => fly(zoomAt(now.current.camera!, now.current.size, now.current.size.width / 2, now.current.size.height / 2, factor));
  const pan = (x: number, y: number) => move({ ...now.current.camera!, x: now.current.camera!.x + x / now.current.camera!.zoom, y: now.current.camera!.y + y / now.current.camera!.zoom });
  const KEYS: Record<string, () => void> = {
    ArrowLeft: () => pan(-STEP_KEY, 0), ArrowRight: () => pan(STEP_KEY, 0), ArrowUp: () => pan(0, -STEP_KEY), ArrowDown: () => pan(0, STEP_KEY),
    "+": () => zoom(1.4), "=": () => zoom(1.4), "-": () => zoom(1 / 1.4), Escape: () => onSelect(null),
  };
  return (
    <div class="tree">
      <canvas
        ref={canvas} tabIndex={0} role="application" aria-label="Passive tree. Tombol panah menggeser, tambah dan kurang mengubah besarnya."
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          stopFlight.current();
          event.currentTarget.setPointerCapture(event.pointerId);
          press.current = { x: event.offsetX, y: event.offsetY, camera: now.current.camera!, isDrag: false };
        }}
        onPointerMove={(event) => {
          const start = press.current;
          if (!start) {
            const hovered = find(event);
            if (hovered === now.current.hovered) return;
            now.current.hovered = hovered;
            event.currentTarget.style.cursor = hovered === null ? "grab" : "pointer";
            return redraw();
          }
          const [x, y] = [event.offsetX - start.x, event.offsetY - start.y];
          start.isDrag ||= Math.hypot(x, y) > 4;
          if (!start.isDrag) return;
          now.current.isMoved = true;
          event.currentTarget.style.cursor = "grabbing";
          move({ ...start.camera, x: start.camera.x - x / start.camera.zoom, y: start.camera.y - y / start.camera.zoom });
        }}
        onPointerUp={(event) => {
          if (press.current && !press.current.isDrag) onSelect(find(event));
          press.current = null;
          event.currentTarget.style.cursor = "grab";
        }}
        onPointerCancel={() => (press.current = null)}
        onPointerLeave={() => {
          now.current.hovered = null;
          redraw();
        }}
        onKeyDown={(event) => {
          if (event.ctrlKey || event.altKey || !Object.hasOwn(KEYS, event.key)) return;
          event.preventDefault();
          KEYS[event.key]();
        }}
      />
      <canvas ref={above} class="above" aria-hidden="true" />
      <div class="moves">
        <button onClick={() => {
          now.current.isMoved = false;
          fly(home());
        }}>Ke karakterku</button>
        <button onClick={() => fly(fit(scene.box, now.current.size, 20))}>Seluruh pohon</button>
        <button aria-label="Perbesar" onClick={() => zoom(1.6)}>+</button>
        <button aria-label="Perkecil" onClick={() => zoom(1 / 1.6)}>−</button>
      </div>
      {children}
    </div>
  );
}
