// Draws the card of the character: the picture on the left, the character in the middle, and what it wears on the right.
import { ICON_NAMES } from "../../core/card.ts";
import { formatNumber } from "../../core/numbers.ts";
import { type Card, type CardGear, INFINITE, type PassiveTree } from "../../core/types.ts";
import { type Art, ART_WIDTH, type Look } from "./art.ts";
import { FACES, font, NARROW, Pen, type SignName } from "./pen.ts";
import { drawTree } from "./tree.ts";

export const [WIDTH, HEIGHT] = [2400, 1350];
const EDGE = 40;
/** Where the columns begin, and how wide they are. */
const MIDDLE = { x: 990, width: 480 };
const RIGHT = { x: 1530, width: WIDTH - 54 - 1530 };
/** Between two pieces of gear next to each other. */
const GUTTER = 30;
/** A row of gear is not higher than this, also when there is little gear. */
const TALLEST = 262;

/** The pictures of all gear are in one picture, in the order of ICON_NAMES. */
export const [ICON_COLUMNS, ICON_SIZE] = [6, 320];

export type CardContent = {
  card: Card;
  /** null: the player does not want it on the card. */
  name: string | null;
  tree: PassiveTree;
  art: Art;
  picture: ImageBitmap;
  icons: ImageBitmap;
  /** Which part of a picture of the player is shown, from 0 for its left side to 1. */
  shift: number;
};

export async function drawCard(canvas: HTMLCanvasElement, content: CardContent): Promise<void> {
  await Promise.all(FACES.map(([weight, family]) => document.fonts.load(font(weight, 40, family), "Aé")));
  [canvas.width, canvas.height] = [WIDTH, HEIGHT];
  const c = canvas.getContext("2d")!;
  c.imageSmoothingQuality = "high";
  const pen = new Pen(c);
  const { art, card, name } = content;
  const { look } = art;
  drawSheet(c, content);
  const title = name ?? card.who;
  const about = name === null ? `level ${card.level}` : `${card.who}, level ${card.level}`;
  const top = look.kind === "paper" ? 200 : 54;
  if (look.kind === "paper") {
    const after = pen.measure(about, font(600, 44)) + 50;
    const size = pen.sizeFor(title, WIDTH - 54 - MIDDLE.x - after, 800, 118, 50);
    pen.write(title, MIDDLE.x - 6, 122, { weight: 800, size, color: look.name, spacing: -size / 40 });
    pen.write(about, WIDTH - 54, 116, { weight: 600, size: 44, color: look.name, align: "right" });
  } else {
    const y = art.titleAt ?? HEIGHT - 104;
    const size = pen.sizeFor(title, ART_WIDTH - 92, 800, 122, 50);
    pen.write(title, 46, y, { weight: 800, size, color: look.name, spacing: -size / 40 });
    pen.write(about, 52, y + 60, { size: 42, color: look.about });
  }
  const treeTop = drawNumbers(pen, card, look, top);
  drawPassives(pen, content, treeTop);
  drawGear(pen, card.gear, look, content.icons, top);
  pen.write("Asisten PoE2", WIDTH - 54, HEIGHT - 12, { weight: 600, size: 22, color: look.mark, align: "right" });
}

/** The picture, and next to it paper of the same colour. */
function drawSheet(c: CanvasRenderingContext2D, { art, picture, shift }: CardContent): void {
  const { look } = art;
  const ground = c.createLinearGradient(0, 0, 0, HEIGHT);
  look.ground.forEach((color, i) => ground.addColorStop(i / Math.max(1, look.ground.length - 1), color));
  c.fillStyle = ground;
  c.fillRect(0, 0, WIDTH, HEIGHT);
  // As large as the place, and cut off at the sides or below.
  const scale = Math.max(ART_WIDTH / picture.width, HEIGHT / picture.height);
  const [width, height] = [ART_WIDTH / scale, HEIGHT / scale];
  c.drawImage(picture, (picture.width - width) * shift, (picture.height - height) / 2, width, height, 0, 0, ART_WIDTH, HEIGHT);
  if (art.band) drawBand(c, art.band);
  if (look.kind === "night" && !art.isCalm) {
    const y = (art.titleAt ?? HEIGHT - 104) - 330;
    const shade = c.createLinearGradient(0, y, 0, y + 330);
    shade.addColorStop(0, "rgba(10,9,10,0)");
    shade.addColorStop(1, "rgba(10,9,10,.72)");
    c.fillStyle = shade;
    c.fillRect(0, y, ART_WIDTH, HEIGHT - y);
  }
  c.fillStyle = grain(c, look.kind === "paper" ? 9 : 11);
  c.fillRect(ART_WIDTH, 0, WIDTH - ART_WIDTH, HEIGHT);
}

/** The colour that runs along the top of the print goes on over the rest of the card. */
function drawBand(c: CanvasRenderingContext2D, { from, to, height }: NonNullable<Art["band"]>): void {
  const width = to - from;
  const { data } = c.getImageData(from, 0, width, height + 8);
  const colorAt = (y: number): string => {
    const sum = [0, 0, 0];
    let count = 0;
    for (let row = Math.max(0, y - 7); row <= y + 7 && row < height + 8; row++) for (let x = 0; x < width; x += 3, count++) for (let i = 0; i < 3; i++) sum[i] += data[(row * width + x) * 4 + i];
    return sum.map((value) => Math.round(value / count)).join();
  };
  for (let y = 0; y < height; y++) {
    c.fillStyle = `rgba(${colorAt(y)},${1 - Math.min(1, Math.max(0, (y / height - 0.62) / 0.38))})`;
    c.fillRect(ART_WIDTH, y, WIDTH - ART_WIDTH, 1);
  }
}

function grain(c: CanvasRenderingContext2D, strength: number): CanvasPattern {
  const size = 400;
  const image = new ImageData(size, size);
  let seed = 21;
  for (let i = 0; i < size * size; i++) {
    seed = (seed * 48271) % 2147483647;
    image.data.fill(seed % 256, i * 4, i * 4 + 3);
    image.data[i * 4 + 3] = strength * (0.8 + 0.2 * Math.sin(i * 0.21));
  }
  const tile = new OffscreenCanvas(size, size);
  tile.getContext("2d")!.putImageData(image, 0, 0);
  return c.createPattern(tile, "repeat")!;
}

/** The skill and what it does, and how the character holds. Returns where the next part can begin. */
function drawNumbers(pen: Pen, card: Card, look: Look, top: number): number {
  const { x, width } = MIDDLE;
  const end = x + width;
  let y = top;

  const level = card.gemLevel === null ? "" : `level ${card.gemLevel}`;
  const skill = card.skill ?? "Belum ada skill";
  const levelWidth = level ? pen.write(level, end, y + 42, { size: 32, color: look.dim, align: "right" }) + 20 : 0;
  pen.write(skill, x, y + 44, { weight: 800, size: pen.sizeFor(skill, width - levelWidth, 800, 56, 26), color: look.text });
  y += 58;
  // Names of support gems stay in one piece.
  const names = card.supports.map((support) => support.replaceAll(" ", "\u00a0")).join(", ");
  if (names) {
    const isShort = pen.measure(names, font(500, 24)) <= width;
    const size = isShort ? pen.sizeFor(names, width, 500, 29, 24) : 24;
    for (const row of isShort ? [names] : pen.wrap(names, width, font(500, size), 3)) {
      y += 30;
      pen.write(row, x, y, { size, color: look.dim });
    }
  }
  y += 10;

  if (card.dps === null) {
    y += 40;
    pen.write(card.skill ? "PoB tidak punya angka DPS-nya" : "Belum ada DPS", x, y, { size: 29, color: look.dim });
    y += 28;
  } else {
    const number = formatNumber(Math.round(card.dps));
    const label = pen.measure("DPS", font(800, 60)) + 18;
    const size = pen.sizeFor(number, width - label, 800, 190, 72, NARROW);
    const against = `vs ${card.enemy}`;
    const height = size * 0.71;
    y += height + 28;
    const wide = pen.write(number, x - 4, y, { weight: 800, size, family: NARROW, color: look.number, spacing: -3 });
    const isBeside = wide + 20 + pen.measure(against, font(500, 29)) <= width && height > 110;
    pen.write("DPS", x + wide + 18, isBeside ? y - 58 : y, { weight: 800, size: 60, color: look.text });
    if (!isBeside) y += 40;
    pen.write(against, isBeside ? x + wide + 20 : x, isBeside ? y - 10 : y, { size: 29, color: look.dim });
    y += 34;
  }
  pen.rule(x, y, width, look.line);
  y += 22;

  const vitals: [SignName, string, number, string][] = [["life", "Life", card.life, look.life], ["shield", "Energy Shield", card.energyShield, look.shield]];
  vitals.filter(([name, , value]) => name === "life" || value > 0).forEach(([name, label, value, color], i) => {
    const left = x + i * width * 0.44;
    pen.sign(name, left, y + 10, 42, color);
    const text = formatNumber(value);
    pen.write(text, left + 56, y + 46, { weight: 800, size: pen.sizeFor(text, width * 0.44 - 66, 800, 56, 30, NARROW), family: NARROW, color: look.text });
    pen.write(label, left + 56, y + 78, { size: 27, color: look.dim });
  });
  y += 100;
  pen.rule(x, y, width, look.line);
  y += 14;

  pen.write("Resist", x, y + 32, { weight: 600, size: 27, color: look.dim });
  pen.write("Max hit", end, y + 32, { weight: 600, size: 27, color: look.dim, align: "right" });
  y += 76;
  const step = look.kind === "paper" ? 45 : 47;
  const number = { weight: 800, size: 36, family: NARROW, color: look.text };
  const hit = (value: number) => (value >= INFINITE ? "kebal" : formatNumber(value));
  for (const { type, value, cap, hit: largest } of card.resists) {
    pen.sign(type, x, y - 26, 30, look.element[type]);
    pen.write(`${value < 0 ? "−" : ""}${Math.abs(value)}%`, x + 50, y, number);
    const bar = { x: x + 134, width: width - 270 };
    pen.c.fillStyle = look.line;
    pen.c.fillRect(bar.x, y - 14, bar.width, 4);
    if (value > 0) {
      pen.c.fillStyle = look.element[type];
      pen.c.fillRect(bar.x, y - 18, Math.max(10, bar.width * Math.min(1, value / cap)), 12);
    }
    pen.write(hit(largest), end, y, { ...number, align: "right" });
    y += step;
  }
  pen.sign("Physical", x, y - 26, 30, look.dim);
  pen.write("Physical", x + 50, y, { size: 28, color: look.dim });
  pen.write(hit(card.physicalHit), end, y, { ...number, align: "right" });
  y += 24;
  pen.rule(x, y, width, look.line);
  return y + 6;
}

function drawPassives(pen: Pen, { card, tree, art: { look } }: CardContent, y: number): void {
  const { x, width } = MIDDLE;
  const box = { x: x - 6, y, width: width + 12, height: HEIGHT - EDGE - y };
  if (tree.taken.length === 0) return void pen.write("Belum ada passive", x, y + 40, { weight: 600, size: 27, color: look.dim });
  const text = `${card.points} passive`;
  const title = { x: x - 6, y, width: pen.measure(text, font(600, 27)) + 24, height: 50 };
  // The ground changes a little from top to bottom at night. In the middle it is the same everywhere.
  const ground = look.ground[Math.floor(look.ground.length / 2)];
  drawTree(pen, tree, look, ground, box, title);
  pen.c.strokeStyle = ground;
  pen.c.lineWidth = 9;
  pen.c.font = font(600, 27);
  pen.c.strokeText(text, x, y + 40);
  pen.write(text, x, y + 40, { weight: 600, size: 27, color: look.dim });
}

function drawGear(pen: Pen, gear: CardGear[], look: Look, icons: ImageBitmap, top: number): void {
  if (gear.length === 0) return void pen.write("Belum ada gear yang dipakai", RIGHT.x, top + 42, { size: 32, color: look.dim });
  // An odd one gets the first row for itself.
  const isOdd = gear.length % 2 === 1;
  const rows = Math.ceil(gear.length / 2);
  const height = Math.min(TALLEST, (HEIGHT - EDGE - top) / rows);
  const half = (RIGHT.width - GUTTER) / 2;
  gear.forEach((item, i) => {
    const isWide = isOdd && i === 0;
    const place = isOdd && i > 0 ? i + 1 : i;
    const row = Math.floor(place / 2);
    const box = { x: RIGHT.x + (place % 2) * (half + GUTTER), y: top + row * height, width: isWide ? RIGHT.width : half, height };
    if (row > 0) pen.rule(box.x, box.y - 4, box.width, look.line);
    drawItem(pen, item, look, icons, box, isWide, i);
  });
}

function drawItem(pen: Pen, item: CardGear, look: Look, icons: ImageBitmap, box: { x: number; y: number; width: number; height: number }, isWide: boolean, index: number): void {
  const icon = ICON_NAMES.indexOf(item.icon);
  const size = Math.min(isWide ? 196 : 126, box.height * 0.88);
  pen.c.drawImage(icons, (icon % ICON_COLUMNS) * ICON_SIZE, Math.floor(icon / ICON_COLUMNS) * ICON_SIZE, ICON_SIZE, ICON_SIZE,
    box.x + (isWide ? 88 : 62) - size / 2, box.y + box.height / 2 - 2 - size / 2, size, size);

  const x = box.x + (isWide ? 200 : 138);
  const room = box.x + box.width - x;
  const color = look.rarity[item.rarity];
  let y = box.y + (isWide ? 10 : 4);
  if (item.base === null) {
    const face = pen.sizeFor(item.name, room, 800, isWide ? 34 : 29, 24);
    const rows = pen.wrap(item.name, room, font(800, face), 2);
    rows.forEach((row, i) => pen.write(row, x, y + 38 + i * 30, { weight: 800, size: face, color }));
    y += 40 + rows.length * 30;
  } else {
    const face = pen.sizeFor(item.name, room, 800, isWide ? 40 : 33, 24);
    pen.write(pen.wrap(item.name, room, font(800, face), 1)[0], x, y + 40, { weight: 800, size: face, color });
    pen.write(pen.wrap(item.base, room, font(500, 24), 1)[0], x, y + (isWide ? 74 : 69), { size: 24, color: look.dim });
    y += isWide ? 114 : 98;
  }

  const lowest = box.y + box.height - (item.gift ? 54 : 16);
  const start = y;
  if (isWide) {
    const column = room * 0.435;
    item.lines.filter((line, i) => i < 4 || pen.measure(line, font(500, LEAST, NARROW)) <= column).slice(0, 4).forEach((line, i) => {
      const isSecond = i % 2 === 1;
      drawLine(pen, line, x + (isSecond ? column : 0), y + Math.floor(i / 2) * 36, isSecond ? room - column : column - 14, 26, look.text, 1);
    });
  } else {
    // First what can be read to its end, and what cannot only when there is nothing else.
    const isWhole = (line: string, rows: number) => !pen.wrap(line, room, font(500, LEAST, NARROW), rows).at(-1)!.endsWith("…");
    for (const mayEnd of [false, true]) {
      if (mayEnd && y > start) break;
      for (const line of item.lines) {
        const rows = Math.min(2, Math.floor((lowest - y) / 28) + 1);
        if (rows < 1) break;
        if (mayEnd || isWhole(line, rows)) y += 28 * drawLine(pen, line, x, y, room, 24.5, look.text, rows);
      }
    }
  }

  if (!item.gift) return;
  const text = item.gift.kind === "source" ? "Sumber DPS" : `+${formatNumber(Math.max(1, Math.round(item.gift.percent)))}% ${item.gift.kind === "dps" ? "DPS" : "max hit"}`;
  const width = pen.measure(text, font(700, 25)) + 24;
  const label = { x: isWide ? box.x + box.width - width : x, y: box.y + box.height - 46 };
  const { c } = pen;
  c.save();
  c.translate(label.x + width / 2, label.y + 18);
  // A little crooked, like a stamp.
  c.rotate((((index * 37) % 11) / 10 - 0.5) * 0.02);
  c.fillStyle = item.gift.kind === "hit" ? look.hitLabel : look.red;
  c.beginPath();
  c.roundRect(-width / 2, -18, width, 36, 3);
  c.fill();
  c.restore();
  pen.write(text, label.x + 12, label.y + 27, { weight: 700, size: 25, color: "#f8efd9" });
}

/** The smallest letters for a long line. */
const LEAST = 21;

/** Narrower letters for a longer line, and then a second line. Returns how many it took. */
function drawLine(pen: Pen, text: string, x: number, y: number, room: number, size: number, color: string, most: number): number {
  if (pen.measure(text, font(500, size)) <= room) {
    pen.write(text, x, y, { size, color });
    return 1;
  }
  const narrow = pen.sizeFor(text, room, 500, Math.floor(size) + 1, LEAST, NARROW);
  const rows = pen.wrap(text, room, font(500, narrow, NARROW), most);
  rows.forEach((row, i) => pen.write(row, x, y + i * 28, { size: narrow, family: NARROW, color }));
  return rows.length;
}

