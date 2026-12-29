// Makes the pictures for the card out of the paintings (unduh.mjs) and the rendered gear (ikon.py). Needs ffmpeg.
// node packaging/kartu/buat.mjs <folder with the paintings> <folder with the gear>
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ICON_NAMES } from "../../app/core/card.ts";

const [PAINTINGS, GEAR] = process.argv.slice(2);
const OUT = fileURLToPath(new URL("../../app/ui/assets/kartu/", import.meta.url));
const [WIDTH, HEIGHT] = [940, 1350];
/** The paper of the cards, like PAPER in app/ui/card/art.ts. */
const GROUND = [223, 211, 186];

/** at: the left upper corner and the width in the file, for a part of 940 by 1350. rim: clean paper at the right side of that part, which gets
 * the colour of the card. over: how many pixels at that side go over into it. */
const PARTS = {
  lu: { at: [23, 33, 1062], rim: [890, 480, 40, 330] },
  benkei: { at: [153, 156, 2389] },
  asahina: { at: [14, 64, 996], rim: [880, 330, 50, 260], over: 40 },
  hangaku: { at: [290, 330, 5170] },
  huarong: { at: [36, 30, 1575] },
  tomoe: { at: [2, 5, 731] },
  komagine: { at: [790, 925, 3640] },
  kerangka: { at: [38, 38, 2490] },
  takiyasha: { at: [40, 40, 2500] },
  gongsun: { at: [36, 24, 1032] },
};

const run = (args, input) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { input, maxBuffer: 1 << 28 });
const raw = (width, height, format) => ["-f", "rawvideo", "-pix_fmt", format, "-s", `${width}x${height}`, "-i", "-"];

for (const [id, { at: [x, y, width], rim, over: soft = 14 }] of Object.entries(PARTS)) {
  const height = Math.round((width * HEIGHT) / WIDTH);
  const pixels = run(["-i", join(PAINTINGS, `${id}.jpg`), "-vf", `crop=${width}:${height}:${x}:${y},scale=${WIDTH}:${HEIGHT}:flags=lanczos`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
  if (rim) {
    const sum = [0, 0, 0];
    for (let v = rim[1]; v < rim[1] + rim[3]; v++) for (let u = rim[0]; u < rim[0] + rim[2]; u++) for (let i = 0; i < 3; i++) sum[i] += pixels[(v * WIDTH + u) * 3 + i];
    const gain = sum.map((value, i) => GROUND[i] / (value / (rim[2] * rim[3])));
    console.log(id, "paper", sum.map((value) => Math.round(value / (rim[2] * rim[3]))).join());
    for (let v = 0; v < HEIGHT; v++) for (let u = 0; u < WIDTH; u++) {
      // Under the band along the top the colours stay as they are. The last pixels go over into the paper of the card.
      const down = Math.min(1, Math.max(0, (v - 170) / 90));
      const over = down * Math.max(0, (u - WIDTH + soft) / soft);
      for (let i = 0; i < 3; i++) {
        const p = (v * WIDTH + u) * 3 + i;
        pixels[p] = Math.min(255, pixels[p] * (1 + (gain[i] - 1) * down) * (1 - over) + GROUND[i] * over);
      }
    }
  }
  run([...raw(WIDTH, HEIGHT, "rgb24"), "-c:v", "libwebp", "-quality", "88", join(OUT, `${id}.webp`)], pixels);
  // For the list of pictures.
  run([...raw(WIDTH, HEIGHT, "rgb24"), "-vf", "scale=188:270:flags=lanczos", "-c:v", "libwebp", "-quality", "82", join(OUT, `${id}-kecil.webp`)], pixels);
}

// ---- Gear: cut into a few flat colours with a line of ink around it, like the prints

const [COLUMNS, SIZE] = [6, 320];
const INK = [27, 22, 19];
const hex = (text) => [1, 3, 5].map((i) => parseInt(text.slice(i, i + 2), 16));
const TONES = {
  warm: ["#5a2f1c", "#a5602e", "#d79a4b", "#f0d59a"], steel: ["#2f4150", "#5f7e93", "#a3bcc6", "#e9e6d6"], red: ["#6e1512", "#b5322c", "#d85a45", "#f3c9a8"],
  blue: ["#123a63", "#1d5f9b", "#5f9fce", "#dfeaf0"], pale: ["#7a6a53", "#b5a283", "#e2d3b0", "#f8efd9"],
};
for (const kind in TONES) TONES[kind] = TONES[kind].map(hex);
const AROUND = [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, 2], [2, -2], [-2, -2]];

function kindOf(r, g, b) {
  const [high, low] = [Math.max(r, g, b), Math.min(r, g, b)];
  if (r > 1.9 * g && r > 90) return "red";
  if (b > r * 1.35 && (high - low) / high > 0.35) return "blue";
  if (r > b * 1.22) return (high - low) / high > 0.3 ? "warm" : "pale";
  return "steel";
}

/** What ikon.py renders. */
const RENDERED = 640;
const pictures = ICON_NAMES.map((name) => {
  const file = join(GEAR, `${name}.png`);
  const pixels = run(["-i", file, "-f", "rawvideo", "-pix_fmt", "rgba", "-"]);
  if (pixels.length !== RENDERED * RENDERED * 4) throw new Error(`${name}: another size than ${RENDERED}`);
  // Every thing gets as large as its place.
  let [left, top, right, bottom] = [RENDERED, RENDERED, 0, 0];
  for (let v = 0; v < RENDERED; v++) for (let u = 0; u < RENDERED; u++) if (pixels[(v * RENDERED + u) * 4 + 3] > 120) [left, top, right, bottom] = [Math.min(left, u), Math.min(top, v), Math.max(right, u), Math.max(bottom, v)];
  const side = Math.max(right - left, bottom - top) + 24;
  const [x, y] = [Math.round((left + right - side) / 2) + RENDERED, Math.round((top + bottom - side) / 2) + RENDERED];
  return run(["-i", file, "-vf", `pad=${RENDERED * 3}:${RENDERED * 3}:${RENDERED}:${RENDERED}:color=black@0,crop=${side}:${side}:${x}:${y},scale=${SIZE}:${SIZE}:flags=area,gblur=sigma=1.3:planes=7`, "-f", "rawvideo", "-pix_fmt", "rgba", "-"]);
});
const rows = Math.ceil(ICON_NAMES.length / COLUMNS);
for (const look of ["siang", "malam"]) {
  const sheet = Buffer.alloc(COLUMNS * SIZE * rows * SIZE * 4);
  pictures.forEach((from, icon) => {
    const isSolid = (u, v) => u >= 0 && v >= 0 && u < SIZE && v < SIZE && from[(v * SIZE + u) * 4 + 3] > 120;
    for (let v = 0; v < SIZE; v++) for (let u = 0; u < SIZE; u++) {
      if (!isSolid(u, v)) continue;
      const p = (v * SIZE + u) * 4;
      const [r, g, b] = [from[p], from[p + 1], from[p + 2]];
      const light = Math.min(1, ((r * 0.3 + g * 0.59 + b * 0.11) / 255) * 1.25);
      const tones = TONES[kindOf(r, g, b)];
      const isEdge = AROUND.some(([x, y]) => !isSolid(u + x, v + y));
      // On a dark card a line of ink could not be seen.
      const color = isEdge ? (look === "siang" ? INK : tones[2]) : light < 0.13 ? INK : tones[light < 0.3 ? 0 : light < 0.5 ? 1 : light < 0.74 ? 2 : 3];
      sheet.set([...color, 255], ((Math.floor(icon / COLUMNS) * SIZE + v) * COLUMNS * SIZE + (icon % COLUMNS) * SIZE + u) * 4);
    }
  });
  run([...raw(COLUMNS * SIZE, rows * SIZE, "rgba"), "-c:v", "libwebp", "-lossless", "1", join(OUT, `ikon-${look}.webp`)], sheet);
}
