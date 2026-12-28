// The passive tree on the screen: moves with the mouse, the wheel, the keys and its buttons.
import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useMemo, useRef } from "preact/hooks";
import type { PassiveTree, PassiveWorth, RouteStep } from "../../core/types.ts";
import { isCalm } from "../motion.tsx";
import { boxOf, type Camera, clampCamera, fit, nearest, type Size, toTree, zoomAt } from "./camera.ts";
import { drawTree, makeScene } from "./draw.ts";

type TreeViewProps = {
  /** Whose tree it is: another character starts at its own place. */
  owner: string;
  tree: PassiveTree;
  worth: PassiveWorth[];
  /** What is still to come of the plan. number: of the step. */
  route: (Pick<RouteStep, "id" | "nodes"> & { number: number })[];
  matches: ReadonlySet<number> | null;
  selected: number | null;
  onSelect: (id: number | null) => void;
  /** Where to look now. Another object means: go there. */
  goal: { ids: number[] } | null;
  children?: ComponentChildren;
};

const [FLIGHT, LIGHTING, STEP_KEY] = [380, 750, 90];
/** The search is above, and the buttons and what the colours mean below. */
const AROUND = { side: 60, top: 66, bottom: 106 };
/** Where the player looked, for when they come back from another screen. */
let remembered: { owner: string; camera: Camera } | null = null;

export function TreeView({ owner, tree, worth, route, matches, selected, onSelect, goal, children }: TreeViewProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useMemo(() => makeScene(tree), [tree]);
  const now = useRef({ camera: null as Camera | null, size: { width: 0, height: 0 } as Size, hovered: null as number | null, lit: 1, frame: 0, isMoved: false });
  const taken = useMemo(() => new Set(tree.taken.map(({ id }) => id)), [tree]);
  const lights = useMemo(() => new Map(worth.map((one) => [one.id, one])), [worth]);
  const order = useMemo(() => route.flatMap(({ id, nodes, number }) => nodes.map((node) => [node, node === id ? number : null] as const)), [route]);

  const draw = () => {
    const { camera, size, hovered, lit } = now.current;
    const element = canvas.current;
    if (!camera || !element || size.width === 0) return;
    drawTree(element.getContext("2d")!, scene, {
      camera, size, ratio: devicePixelRatio, taken, worth: lights, matches, selected, hovered, route: new Map(order.slice(0, Math.ceil(order.length * lit))),
    });
    // For the tests, and for nobody else.
    element.dataset.view = [camera.x, camera.y, camera.zoom].join();
  };
  const latest = useRef(draw);
  latest.current = draw;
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

  useEffect(redraw, [scene, lights, matches, selected]);
  // Until the player has looked elsewhere, all of the way is in sight.
  useEffect(() => {
    if (!now.current.isMoved && now.current.camera && order.length > 0) fly(home());
  }, [order.map(([id]) => id).join()]);
  // A new way lights up from the character on.
  useEffect(() => animate(LIGHTING, (part) => {
    now.current.lit = part;
    redraw();
  }), [order.map(([id]) => id).join()]);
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
