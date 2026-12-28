// Draws the passive tree, in stone and gold like the opening. Only what is in sight, and only when something has changed.
import { makeGraph } from "../../core/passive-tree.ts";
import type { PassiveTree, PassiveWorth, TreeLine, TreeNode } from "../../core/types.ts";
import { type Box, boxOf, type Camera, type Size, SIZES, toScreen } from "./camera.ts";
import { colourOf } from "./colours.ts";

type Dot = TreeNode & { colour: string };
/** from, to, isBack: the part of the circle between both ends. */
export type Curve = TreeLine & { p: Dot; q: Dot; from: number; to: number; isBack: boolean };
export type Scene = { dots: Map<number, Dot>; curves: Curve[]; box: Box; className: string; ascendancy: string; ascendancies: { name: string; x: number; y: number }[] };

export type Look = {
  camera: Camera;
  size: Size;
  /** Pixels of the screen for each pixel of the page. */
  ratio: number;
  taken: ReadonlySet<number>;
  /** The passives of the plan that light up now, with the number of the step for those that it goes for. */
  route: ReadonlyMap<number, number | null>;
  /** What is given back for it. */
  dropped: ReadonlySet<number>;
  worth: ReadonlyMap<number, PassiveWorth>;
  /** What the player looks for, or null. */
  matches: ReadonlySet<number> | null;
  selected: number | null;
  hovered: number | null;
  /** The light is on a picture of its own above this one. */
  hasLight: boolean;
};

export function makeScene(tree: PassiveTree): Scene {
  const dots = new Map(tree.nodes.map((node) => [node.id, { ...node, colour: node.isAttribute ? "#7d745f" : colourOf(node.stats).value }]));
  const start = dots.get(tree.start)!;
  // The tree has no lines to where the class starts.
  const first: TreeLine[] = (makeGraph(tree).links.get(tree.start) ?? []).filter((id) => !dots.get(id)!.ascendancy).map((id) => ({ a: tree.start, b: id }));
  const curves = [...tree.lines, ...first].map((line): Curve => {
    const [p, q] = [dots.get(line.a)!, dots.get(line.b)!];
    if (!line.r) return { ...line, p, q, from: 0, to: 0, isBack: false };
    const from = Math.atan2(p.y - line.cy!, p.x - line.cx!);
    // The short way around.
    const turn = Math.atan2(Math.sin(Math.atan2(q.y - line.cy!, q.x - line.cx!) - from), Math.cos(Math.atan2(q.y - line.cy!, q.x - line.cx!) - from));
    return { ...line, p, q, from, to: from + turn, isBack: turn < 0 };
  });
  const names = [...new Set(tree.nodes.flatMap(({ ascendancy }) => ascendancy ?? []))];
  const ascendancies = names.map((name) => {
    const box = boxOf(tree.nodes.filter(({ ascendancy }) => ascendancy === name))!;
    return { name, x: (box.left + box.right) / 2, y: box.bottom + 260 };
  });
  // With room for the names of the ascendancies, which are at the edge.
  const box = boxOf([...dots.values(), ...ascendancies.flatMap(({ x, y }) => [{ x: x - 2000, y }, { x: x + 2000, y }])]) ?? { left: start.x, top: start.y, right: start.x, bottom: start.y };
  return { dots, curves, box, className: tree.className, ascendancy: tree.ascendancy, ascendancies };
}

/** What the parts of the tree are about: strength left below, dexterity right below, intelligence above, and what is between them. */
const REGIONS = [[-6600, 3800, "150,60,40"], [0, 7600, "150,110,40"], [6600, 3800, "70,130,60"], [6600, -3800, "50,120,120"], [0, -7700, "60,90,170"], [-6500, -3800, "120,70,140"]] as const;
const [GOLD, PALE, DARK_GOLD] = ["#d9a441", "#ffd873", "#5c4313"];
export const LIGHTS = { own: "#ffb23f", damage: "#ff7a3c", survival: "#46c98a", lost: "#ff4a26" };

const makeCanvas = (size: number, paint: (context: CanvasRenderingContext2D) => void) => {
  const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size });
  paint(canvas.getContext("2d")!);
  return canvas;
};
export const glow = (colour: string) => makeCanvas(128, (context) => {
  const light = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, strength] of [[0, "ee"], [0.3, "66"], [1, "00"]] as const) light.addColorStop(at, colour + strength);
  context.fillStyle = light;
  context.fillRect(0, 0, 128, 128);
});
/** The grain of the stone, always the same. */
const grain = () => makeCanvas(256, (context) => {
  const image = context.createImageData(256, 256);
  let seed = 7;
  for (let i = 0; i < image.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    image.data.set([190, 190, 190, ((seed % 100) / 100) ** 2 * 15], i);
  }
  context.putImageData(image, 0, 0);
});
let materials: { own: HTMLCanvasElement; damage: HTMLCanvasElement; survival: HTMLCanvasElement; stone: HTMLCanvasElement } | undefined;

export function drawTree(context: CanvasRenderingContext2D, { dots, curves, className, ascendancy, ascendancies }: Scene, look: Look): void {
  materials ??= { own: glow(LIGHTS.own), damage: glow(LIGHTS.damage), survival: glow(LIGHTS.survival), stone: grain() };
  const { camera, size: { width, height }, ratio, taken, route, dropped, worth, matches, selected, hovered, hasLight } = look;
  const { zoom } = camera;
  const at = (x: number, y: number) => toScreen(camera, look.size, x, y);
  const isLit = ({ id }: Dot) => (taken.has(id) && !dropped.has(id)) || route.has(id);
  const isOther = (dot: Dot) => dot.ascendancy !== undefined && dot.ascendancy !== ascendancy;
  const isSeen = ({ x, y }: Dot) => {
    const [left, top] = at(x, y);
    return left > -90 && left < width + 90 && top > -90 && top < height + 90;
  };

  // ---- The stone
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.globalAlpha = 1;
  context.globalCompositeOperation = "source-over";
  context.fillStyle = "#0a0a0d";
  context.fillRect(0, 0, width, height);
  for (const [x, y, colour] of REGIONS) {
    const [left, top] = at(x, y);
    const fog = context.createRadialGradient(left, top, 0, left, top, 8200 * zoom);
    fog.addColorStop(0, `rgba(${colour},.2)`);
    fog.addColorStop(1, `rgba(${colour},0)`);
    context.fillStyle = fog;
    context.fillRect(0, 0, width, height);
  }
  context.fillStyle = context.createPattern(materials.stone, "repeat")!;
  context.fillRect(0, 0, width, height);

  // ---- The middle
  const [middle, center] = at(0, 0);
  context.strokeStyle = "#4b3f24";
  for (const [radius, line, least] of [[1500, 14, 1], [1400, 4, 0.6]]) {
    context.lineWidth = Math.max(least, line * zoom);
    context.beginPath();
    context.arc(middle, center, radius * zoom, 0, 7);
    context.stroke();
  }
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "#c9a55a";
  context.font = `800 ${Math.max(15, 420 * zoom)}px "Alegreya SC"`;
  context.fillText(className, middle, center);

  // ---- The connections
  const trace = (isWanted: (curve: Curve) => boolean) => {
    context.beginPath();
    for (const curve of curves) {
      const { p, q, cx, cy, r, from, to, isBack } = curve;
      if (!isWanted(curve) || !(isSeen(p) || isSeen(q))) continue;
      const [left, top] = at(p.x, p.y);
      context.moveTo(left, top);
      if (r) context.arc(...at(cx!, cy!), r * zoom, from, to, isBack);
      else context.lineTo(...at(q.x, q.y));
    }
  };
  const stroke = (colour: string, line: number, least: number, alpha = 1) => {
    context.strokeStyle = colour;
    context.lineWidth = Math.max(least, line * zoom);
    context.globalAlpha = alpha;
    context.stroke();
    context.globalAlpha = 1;
  };
  /** Every character has the start of its class, and of the ascendancy that it chose. */
  const isRoot = (dot: Dot) => dot.kind.endsWith("Start") && !isOther(dot);
  const isTaken = (dot: Dot) => taken.has(dot.id) || isRoot(dot);
  const isLost = ({ p, q }: Curve) => isTaken(p) && isTaken(q) && (dropped.has(p.id) || dropped.has(q.id));
  const isOwn = (curve: Curve) => isTaken(curve.p) && isTaken(curve.q) && !isLost(curve);
  const isPlanned = (curve: Curve) => !isOwn(curve) && (isLit(curve.p) || isRoot(curve.p)) && (isLit(curve.q) || isRoot(curve.q));
  context.lineCap = "round";
  trace((curve) => !isOwn(curve) && !isLost(curve) && !isPlanned(curve) && curve.p.kind !== "ClassStart");
  stroke("#000", 15, 0.6, 0.6);
  stroke(zoom < 0.06 ? "#5d5233" : "#51482f", 7, 0.6, matches ? 0.6 : 1);
  if (dropped.size > 0) {
    trace(isLost);
    stroke("#2b0d07", 22, 2.4);
    stroke("#a8391f", 9, 1.3);
  }
  trace(isOwn);
  stroke(DARK_GOLD, 22, 2.4);
  stroke(GOLD, 10, 1.3);
  trace(isPlanned);
  if (hasLight) {
    stroke(DARK_GOLD, 22, 2.4);
    stroke("#f2c25c", 10, 1.4);
  } else {
    context.globalCompositeOperation = "lighter";
    stroke("#ff8a1e", 90, 9, 0.16);
    stroke("#ff8a1e", 44, 5, 0.3);
    context.globalCompositeOperation = "source-over";
    stroke(PALE, 13, 1.8);
  }

  // ---- The light of what is worth it, and of what the character has
  const seen = [...dots.values()].filter((dot) => dot.kind !== "ClassStart" && isSeen(dot));
  const shine = (light: HTMLCanvasElement, { x, y }: Dot, radius: number, alpha: number) => {
    const [left, top] = at(x, y);
    context.globalAlpha = alpha;
    context.drawImage(light, left - radius, top - radius, 2 * radius, 2 * radius);
  };
  context.globalCompositeOperation = "lighter";
  for (const dot of seen) {
    const value = worth.get(dot.id);
    if (matches ? matches.has(dot.id) : !hasLight && isLit(dot) && dot.kind !== "Normal") shine(materials.own, dot, 190 * zoom + 5, 0.7);
    else if (!hasLight && !matches && value && !isLit(dot)) {
      const strength = Math.min(1, Math.max(value.dps ?? 0, value.toughness) / 22);
      shine((value.dps ?? 0) >= value.toughness ? materials.damage : materials.survival, dot, (110 + 170 * strength) * zoom + 5, 0.45 + 0.5 * strength);
    }
  }
  context.globalCompositeOperation = "source-over";

  // ---- The passives
  for (const dot of seen) drawDot(context, dot, at(dot.x, dot.y), zoom, isLit(dot) ? "lit" : dropped.has(dot.id) ? "lost" : "dark", (matches && !matches.has(dot.id) && !isLit(dot)) || isOther(dot) ? 0.4 : 1, route.get(dot.id) ?? null);
  context.globalAlpha = 1;
  for (const [id, colour, line] of [[hovered, "#e9d9ae", 1.5], [selected, "#fff6cf", 2.5]] as const) {
    const dot = id === null ? undefined : dots.get(id);
    if (!dot) continue;
    context.strokeStyle = colour;
    context.lineWidth = line;
    context.beginPath();
    context.arc(...at(dot.x, dot.y), Math.max(6, SIZES[dot.kind] * zoom * 1.55 + 3), 0, 7);
    context.stroke();
  }

  drawNames(context, look, seen, isLit);
  context.font = `800 ${Math.max(13, 330 * zoom)}px "Alegreya SC"`;
  for (const { name, x, y } of ascendancies) {
    const [left, top] = at(x, y);
    write(context, name, left, top, name === ascendancy ? "#ffe3a0" : "#8d836c");
  }

  // ---- Darker towards the edges
  const edge = context.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.45, width / 2, height / 2, Math.hypot(width, height) * 0.56);
  edge.addColorStop(0, "rgba(5,5,8,0)");
  edge.addColorStop(1, "rgba(5,5,8,.7)");
  context.fillStyle = edge;
  context.fillRect(0, 0, width, height);
}

function drawDot(context: CanvasRenderingContext2D, { kind, colour, isAttribute }: Dot, [x, y]: [number, number], zoom: number, state: "lit" | "lost" | "dark", alpha: number, step: number | null): void {
  const [isSmall, isLit, isLost] = [kind === "Normal", state === "lit", state === "lost"];
  // The number of a step can always be read.
  const radius = Math.max(isSmall ? 0.75 : step === null ? 1.7 : 8.5, SIZES[kind] * zoom);
  const shape = (radius: number) => {
    context.beginPath();
    if (kind === "Keystone") for (let i = 0; i < 8; i++) context.lineTo(x + Math.cos(Math.PI / 8 + (i * Math.PI) / 4) * radius, y + Math.sin(Math.PI / 8 + (i * Math.PI) / 4) * radius);
    else if (kind === "Socket") for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) context.lineTo(x + dx * radius, y + dy * radius);
    else context.arc(x, y, radius, 0, 7);
    context.closePath();
  };
  context.globalAlpha = alpha;
  if (radius < 3) {
    shape(radius);
    context.fillStyle = isLit ? PALE : isLost ? "#c2472a" : isSmall ? "#6b6250" : colour;
    context.fill();
    return;
  }
  shape(radius * 1.16);
  context.fillStyle = "#050506";
  context.fill();
  const metal = context.createRadialGradient(x - radius * 0.3, y - radius * 0.35, radius * 0.05, x, y, radius);
  for (const [at, shade] of isLit ? ([[0, "#fff3c4"], [0.45, "#f5b83c"], [1, "#8a4d0c"]] as const) : isLost ? ([[0, "#7a2413"], [1, "#1c0805"]] as const) : ([[0, "#2c2a2a"], [1, "#111013"]] as const)) metal.addColorStop(at, shade);
  shape(radius);
  context.fillStyle = metal;
  context.fill();
  if (!isLit && !isLost && !isAttribute) {
    shape(radius * (isSmall ? 0.42 : 0.5));
    context.fillStyle = colour;
    context.globalAlpha = alpha * (isSmall ? 0.75 : 0.95);
    context.fill();
    context.globalAlpha = alpha;
  }
  shape(radius);
  context.strokeStyle = isLit ? "#ffe9a6" : isLost ? "#e0583a" : isSmall ? "#5d5236" : "#a07c38";
  context.lineWidth = Math.max(0.7, (isSmall ? 5 : 8) * zoom);
  context.stroke();
  // Crossed out, so that it does not depend on the colour alone.
  if (isLost && radius > 4) {
    context.beginPath();
    for (const side of [-1, 1]) context.moveTo(x - 0.45 * radius, y - 0.45 * radius * side), context.lineTo(x + 0.45 * radius, y + 0.45 * radius * side);
    context.strokeStyle = "#ff9a7c";
    context.lineWidth = Math.max(1.2, 0.16 * radius);
    context.stroke();
  }
  if (!isSmall && !isLost && radius > 7) {
    shape(radius * 0.76);
    context.strokeStyle = isLit ? "#7a470b" : "#5a4620";
    context.lineWidth = Math.max(0.6, 4 * zoom);
    context.stroke();
  }
  if (step !== null) {
    context.fillStyle = "#241300";
    context.font = `800 ${Math.round(radius * (step > 9 ? 1.05 : 1.25))}px "Barlow Condensed"`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(String(step), x, y + radius * 0.06);
  }
}

function write(context: CanvasRenderingContext2D, text: string, x: number, y: number, colour: string): void {
  context.lineWidth = 3.5;
  context.lineJoin = "round";
  context.strokeStyle = "#08080a";
  context.strokeText(text, x, y);
  context.fillStyle = colour;
  context.fillText(text, x, y);
}

/** For example "+42% DPS, 4 poin". */
export const describeWorth = ({ dps, toughness, points }: PassiveWorth): string =>
  `${(dps ?? 0) >= toughness ? `+${Math.round(dps ?? 0)}% DPS` : `+${Math.round(toughness)}% ketahanan`}, ${points} poin`;

/** The names that matter most first, and none over another. */
function drawNames(context: CanvasRenderingContext2D, { camera, size, worth, matches, selected, hovered }: Look, seen: Dot[], isLit: (dot: Dot) => boolean): void {
  const { zoom } = camera;
  const letters = Math.min(17, Math.max(12.5, 74 * zoom));
  const ranked = seen.flatMap((dot) => {
    const value = worth.get(dot.id);
    const isLooked = dot.id === selected || dot.id === hovered;
    const isMatch = matches?.has(dot.id) ?? false;
    if (!isLooked && !isMatch && (dot.kind === "Normal" || dot.kind === "Socket" || dot.kind === "AscendClassStart")) return [];
    const rank = (isLooked ? 4000 : 0) + (isMatch ? 2000 : 0) + (isLit(dot) ? 1000 : 0) + (value ? 100 + Math.max(value.dps ?? 0, value.toughness) : 0);
    // Further away only what matters, and from very far nothing but what the player points at.
    return isLooked || (zoom > 0.2 || rank > 0) && zoom > 0.075 ? [{ dot, value, rank }] : [];
  }).sort((a, b) => b.rank - a.rank);
  const used: Box[] = [];
  context.textAlign = "center";
  context.textBaseline = "top";
  for (const { dot, value, rank } of ranked) {
    const [x, y] = toScreen(camera, size, dot.x, dot.y);
    const radius = Math.max(isLit(dot) ? 8 : 4, SIZES[dot.kind] * zoom);
    const worthText = value && !isLit(dot) && zoom > 0.15 ? describeWorth(value) : null;
    context.font = `800 ${letters}px "Alegreya SC"`;
    const half = Math.max(context.measureText(dot.name).width, worthText ? 118 : 0) / 2 + 3;
    const top = y + radius * 1.3 + 2;
    const box = { left: x - half, top: y - radius, right: x + half, bottom: top + letters + (worthText ? 17 : 2) };
    if (used.some((other) => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top)) continue;
    used.push(box);
    write(context, dot.name, x, top, isLit(dot) || matches?.has(dot.id) ? "#ffe3a0" : rank > 0 ? "#d9cdb0" : "#7f7764");
    if (!worthText) continue;
    context.font = `600 13px "Barlow Condensed"`;
    write(context, worthText, x, top + letters + 2, (value!.dps ?? 0) >= value!.toughness ? "#ff9d6b" : "#7fdcae");
  }
}
