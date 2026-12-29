// The way of the character through the passive tree, in ink: only the part where it has been.
import { type Box, placeLabels, type Point } from "../../core/card-labels.ts";
import type { PassiveTree, TreeLine, TreeNode } from "../../core/types.ts";
import type { Look } from "./art.ts";
import { font, type Pen } from "./pen.ts";

const isBig = ({ kind }: TreeNode) => kind === "Notable" || kind === "Keystone";
/** Room for the names around the way. */
const [ASIDE, ABOVE] = [40, 150];
const MOST_NAMES = 8;

/** ground: the colour behind it. title: what is written in the corner already. */
export function drawTree(pen: Pen, tree: PassiveTree, look: Look, ground: string, box: Box, title: Box): void {
  const { c } = pen;
  const nodes = new Map(tree.nodes.map((node) => [node.id, node]));
  const own = new Set([...tree.taken.map(({ id }) => id), tree.start].filter((id) => nodes.has(id) && !nodes.get(id)!.ascendancy));
  const mine = [...own].map((id) => nodes.get(id)!);
  const lines = tree.lines.filter(({ a, b }) => nodes.has(a) && nodes.has(b) && !nodes.get(a)!.ascendancy && !nodes.get(b)!.ascendancy);

  const [xs, ys] = [mine.map(({ x }) => x), mine.map(({ y }) => y)];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // One passive alone would fill everything.
  const zoom = Math.min((box.width - ASIDE) / Math.max(right - left, 2500), (box.height - ABOVE) / Math.max(bottom - top, 1500));
  const at = ({ x, y }: Point): Point => ({ x: box.x + box.width / 2 + (x - (left + right) / 2) * zoom, y: box.y + box.height / 2 + 8 + (y - (top + bottom) / 2) * zoom });
  /** Thinner when the way is long. */
  const pace = Math.min(1, Math.max(0.42, zoom / 0.055));

  c.save();
  c.beginPath();
  c.rect(box.x, box.y, box.width, box.height);
  c.clip();

  const trace = ({ a, b, cx, cy, r }: TreeLine) => {
    const [from, to] = [nodes.get(a)!, nodes.get(b)!];
    c.beginPath();
    if (r === undefined || cx === undefined || cy === undefined) {
      const [p, q] = [at(from), at(to)];
      c.moveTo(p.x, p.y);
      c.lineTo(q.x, q.y);
    } else {
      const middle = at({ x: cx, y: cy });
      const start = Math.atan2(from.y - cy, from.x - cx);
      const turn = Math.atan2(to.y - cy, to.x - cx) - start;
      const short = Math.atan2(Math.sin(turn), Math.cos(turn));
      c.arc(middle.x, middle.y, r * zoom, start, start + short, short < 0);
    }
    c.stroke();
  };
  const dot = (point: Point, radius: number, color: string) => {
    c.beginPath();
    c.arc(point.x, point.y, radius, 0, 7);
    c.fillStyle = color;
    c.fill();
  };

  // What is around the way, faint.
  [c.strokeStyle, c.lineWidth] = [look.faint, 1.8 * Math.max(pace, 0.6)];
  for (const line of lines) if (!(own.has(line.a) && own.has(line.b))) trace(line);
  for (const node of tree.nodes) if (!node.ascendancy && !own.has(node.id) && node.kind !== "ClassStart") dot(at(node), (node.kind === "Normal" ? 2.6 : 5) * pace, look.faint);

  [c.strokeStyle, c.lineWidth] = [look.red, 7 * pace];
  const way = lines.filter(({ a, b }) => own.has(a) && own.has(b));
  way.forEach(trace);
  // The first passives have no line to the start of the class in PoB's data.
  for (const node of firsts(tree.start, mine, way, nodes)) trace({ a: tree.start, b: node });
  for (const node of mine) {
    dot(at(node), (isBig(node) ? 13 : 7) * pace, look.red);
    if (isBig(node)) dot(at(node), 6.5 * pace, ground);
  }

  const ink = [...mine.map(at), ...way.flatMap(({ a, b }) => {
    const [p, q] = [at(nodes.get(a)!), at(nodes.get(b)!)];
    return [1, 2, 3, 4, 5, 6, 7].map((i) => ({ x: p.x + ((q.x - p.x) * i) / 8, y: p.y + ((q.y - p.y) * i) / 8 }));
  })];
  const face = font(600, 25);
  // A keystone changes how the build works, so its name comes first.
  const named = mine.filter(isBig).sort((a, b) => Number(b.kind === "Keystone") - Number(a.kind === "Keystone"));
  const places = placeLabels(named.map((node) => ({ ...at(node), width: pen.measure(node.name, face) })), ink, box, [title]);
  let count = 0;
  named.forEach(({ name }, i) => {
    const place = places[i];
    if (!place || ++count > MOST_NAMES) return;
    [c.font, c.strokeStyle, c.lineWidth] = [face, ground, 8];
    c.strokeText(name, place.x, place.y + 24);
    pen.write(name, place.x, place.y + 24, { weight: 600, size: 25, color: look.text });
  });
  c.restore();
}

/** Of every part of the way that is not connected to the start: the passive that is the nearest to it. */
function firsts(start: number, mine: TreeNode[], way: TreeLine[], nodes: Map<number, TreeNode>): number[] {
  const from = nodes.get(start);
  if (!from) return [];
  const beside = new Map<number, number[]>();
  for (const { a, b } of way) {
    beside.set(a, [...(beside.get(a) ?? []), b]);
    beside.set(b, [...(beside.get(b) ?? []), a]);
  }
  const left = new Set(mine.map(({ id }) => id));
  const visit = (id: number) => {
    const todo = [id];
    left.delete(id);
    while (todo.length > 0) for (const next of beside.get(todo.pop()!) ?? []) if (left.delete(next)) todo.push(next);
  };
  visit(start);
  const found: number[] = [];
  const away = ({ x, y }: TreeNode) => Math.hypot(x - from.x, y - from.y);
  for (const { id } of [...mine].sort((a, b) => away(a) - away(b))) {
    if (!left.has(id)) continue;
    found.push(id);
    visit(id);
  }
  return found;
}
