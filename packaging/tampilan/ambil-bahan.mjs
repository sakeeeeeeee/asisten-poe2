// Fetches the textures of the scenes, about 17 MB: CC0, from Poly Haven. Each is checked against the checksum that its API gives.
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const FOLDER = join(dirname(fileURLToPath(import.meta.url)), "bahan");
const get = (url) => fetch(url, { headers: { "user-agent": "texture-fetch/1.0" }, signal: AbortSignal.timeout(60_000) });
const filesOf = async (id) => (await get(`https://api.polyhaven.com/files/${id}`)).json();
const save = async ({ url, md5 }, name) => {
  const bytes = Buffer.from(await (await get(url)).arrayBuffer());
  if (createHash("md5").update(bytes).digest("hex") !== md5) throw new Error(`checksum of ${name}`);
  await writeFile(join(FOLDER, name), bytes);
  console.log(name, `${(bytes.length / 1e6).toFixed(1)} MB`);
};

const STONE = "monastery_stone_floor";
await mkdir(join(FOLDER, STONE), { recursive: true });
const [stone, room] = await Promise.all([filesOf(STONE), filesOf("small_empty_room_3")]);
await Promise.all([
  ...["Diffuse", "Rough", "Displacement"].map((map) => save(stone[map]["2k"].jpg, `${STONE}/${map}.jpg`)),
  save(stone.nor_gl["2k"].png, `${STONE}/nor_gl.png`),
  save(room.hdri["1k"].hdr, "ruang.hdr"),
]);
