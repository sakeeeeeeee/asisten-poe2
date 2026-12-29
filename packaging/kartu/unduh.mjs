// Downloads the paintings for the card from Wikimedia Commons, and checks that they are the same files as when the card was made.
// node packaging/kartu/unduh.mjs <folder>
import { createHash } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const PAINTINGS = {
  lu: { title: "Utagawa_Kuniyoshi_Lu_Zhishen_el_monje_tatuado.jpg", sha1: "342601b9c2a2e17bf3c5c87bb5149388833476d5" },
  benkei: { title: "Yoshitoshi_tsuki.jpg", sha1: "c3bfe6674459e0ea605c095868338b1856bb9fd5" },
  asahina: { title: "Asahina Yoshihide 朝夷義秀 (BM 2008,3037.15314).jpg", sha1: "e7c440dacee5a0f0edbe53254c9fdc64e45822ec" },
  hangaku: { title: "Hangakujo LCCN2002700059.jpg", sha1: "ff19070f4b8d28bbb4bf40caa6489854c30fdf39" },
  huarong: { title: "Shoriko kaei shooting a wild goose.jpg", sha1: "384e1ae0885f8d8ede888050bd285c0a4eceb3ac" },
  tomoe: { title: "Kokon hime kagami Tomoe onna by Tsukioka Yoshitoshi.jpg", sha1: "bb89cd6f04554cffa97e014217382290f8d25ac7" },
  komagine: { title: "Komagine Hachibyoe, een pistool op de beschouwer richtend Komagine Hachibyoe (titel op object) Honderd krijgers geselecteerd door Yoshitoshi (serietitel) Kaidai hyaku senso (serietitel op object), RP-P-2002-366.jpg", sha1: "32464723fdefb2c739cc358fea5be8826d41fe58" },
  kerangka: { title: "Takiyasha the Witch and the Skeleton Spectre 2.jpg", sha1: "9023cab0a0a11b5cbb245b4f1975a340da7ecd76" },
  takiyasha: { title: "Takiyasha the Witch and the Skeleton Spectre 1.jpg", sha1: "b5844fff38f5bd53d069ddc0c42e170277f493f4" },
  gongsun: { title: "Nyuunryu Kosonsho 入雲龍公孫勝 (Gongsun Sheng) (BM 2008,3037.10024).jpg", sha1: "6bd40ac5785d13593a4421cfedd52051408a8955" },
};
const headers = { "User-Agent": "public-domain-art-fetch/1.0" };
const wait = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

const folder = process.argv[2];
if (!folder || !existsSync(folder)) throw new Error("give the folder where they should go");
for (const [id, { title, sha1 }] of Object.entries(PAINTINGS)) {
  const path = join(folder, `${id}.jpg`);
  if (existsSync(path)) continue;
  const query = new URLSearchParams({ action: "query", format: "json", titles: `File:${title}`, prop: "imageinfo", iiprop: "url" });
  const answer = await (await fetch(`https://commons.wikimedia.org/w/api.php?${query}`, { headers })).json();
  const url = Object.values(answer.query.pages)[0].imageinfo[0].url.split("?")[0];
  let file = await fetch(url, { headers });
  while (file.status === 429) {
    const seconds = Number(file.headers.get("retry-after")) || 60;
    console.log(`${id}: the site asks to wait ${seconds} seconds`);
    await wait(seconds + 15);
    file = await fetch(url, { headers });
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  if (createHash("sha1").update(bytes).digest("hex") !== sha1) throw new Error(`${id}: not the same file as before`);
  writeFileSync(path, bytes);
  console.log(id, "ok");
  await wait(45);
}
