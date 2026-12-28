// Makes packaging/icon.ico from packaging/icon.png, which comes from packaging/tampilan. Only needed after a change of the picture:
//   npm run icon
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import electron from "electron";
import { _electron } from "playwright-core";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SIZES = [16, 24, 32, 48, 64, 128, 256];
const source = (await readFile(join(ROOT, "packaging/icon.png"))).toString("base64");

const app = await _electron.launch({ executablePath: electron as unknown as string, args: ["-e", ""] });
const images = await app.evaluate(async ({ BrowserWindow }, { source, sizes }) => {
  const window = new BrowserWindow({ show: false, width: 300, height: 300 });
  await window.loadURL("about:blank");
  const pngs: string[] = await window.webContents.executeJavaScript(`(async () => {
    const image = new Image();
    image.src = "data:image/png;base64,${source}";
    await image.decode();
    return ${JSON.stringify(sizes)}.map((size) => {
      const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size });
      const context = canvas.getContext("2d");
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, size, size);
      return canvas.toDataURL("image/png").split(",")[1];
    });
  })()`);
  window.destroy();
  return pngs;
}, { source, sizes: SIZES });
await app.close();

// An .ico is a list of pictures: a header, 16 bytes about each one, and then the files themselves.
const files = images.map((image) => Buffer.from(image, "base64"));
const header = Buffer.alloc(6 + 16 * files.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(files.length, 4);
let offset = header.length;
files.forEach((file, i) => {
  const at = 6 + 16 * i;
  header.writeUInt8(SIZES[i] % 256, at); // 256 is written as 0.
  header.writeUInt8(SIZES[i] % 256, at + 1);
  header.writeUInt16LE(1, at + 4);
  header.writeUInt16LE(32, at + 6);
  header.writeUInt32LE(file.length, at + 8);
  header.writeUInt32LE(offset, at + 12);
  offset += file.length;
});
await writeFile(join(ROOT, "packaging/icon.ico"), Buffer.concat([header, ...files]));
console.log(`packaging/icon.ico, ${SIZES.join(", ")} px`);
