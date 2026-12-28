import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateSync } from "node:zlib";
import { decodeBuildCode, encodeBuildCode, readBuildText } from "../app/core/build-code.ts";
import { downloadBuild, findBuildLink } from "../app/data/build-links.ts";
import { reference } from "./fixtures/builds.ts";

// What the player pastes or opens: a code, a build file, or a link to one.

const kode = (code: string) => (error: any) => error.code === code;

test("kode bolak-balik, juga yang terpotong baris saat disalin", () => {
  const code = encodeBuildCode(reference);
  assert.match(code, /^[\w-]+$/, "aman di dalam chat dan link");
  assert.equal(decodeBuildCode(code), reference);
  assert.equal(readBuildText(` ${code.replace(/(.{76})/g, "$1\r\n")}\n`), reference);
  // PoB itself leaves the filling at the end.
  assert.equal(readBuildText(deflateSync(reference).toString("base64").replaceAll("+", "-").replaceAll("/", "_")), reference);
});

test("isi berkas build juga bisa, dan yang lain ditolak dengan alasannya", () => {
  assert.equal(readBuildText(`\uFEFF${reference}`), reference);
  for (const text of ["", "bukan kode", "Item Class: Rings\nRarity: Rare", "<html></html>", encodeBuildCode("<html></html>")])
    assert.throws(() => readBuildText(text), kode("not_a_build_code"), text);
  const poe1 = `<?xml version="1.0"?>\n<PathOfBuilding>\n<Build level="90"/></PathOfBuilding>`;
  assert.throws(() => readBuildText(poe1), kode("poe1_build"));
  assert.throws(() => readBuildText(encodeBuildCode(poe1)), kode("poe1_build"));
});

test("kode yang mengembang sangat besar tidak dibuka", () => {
  const bom = deflateSync(Buffer.concat([Buffer.from("<PathOfBuilding2"), Buffer.alloc(200_000_000, 32)])).toString("base64url");
  const before = process.memoryUsage().rss;
  assert.throws(() => readBuildText(bom), kode("not_a_build_code"));
  assert.ok(process.memoryUsage().rss - before < 150_000_000);
});

test("link dari situs yang mengizinkan program", () => {
  const dari = (text: string) => findBuildLink(text);
  assert.deepEqual(dari("https://pobb.in/AbC_-123"), { site: "pobb.in", url: "https://pobb.in/AbC_-123/raw" });
  assert.deepEqual(dari(" http://www.pobb.in/AbC123/?x=1#y \n"), { site: "pobb.in", url: "https://pobb.in/AbC123/raw" });
  assert.deepEqual(dari("https://pobb.in/AbC123/raw"), { site: "pobb.in", url: "https://pobb.in/AbC123/raw" });
  assert.deepEqual(dari("pobb.in/u/some.one-1234/AbC123"), { site: "pobb.in", url: "https://pobb.in/u/some.one-1234/AbC123/raw" });
  assert.deepEqual(dari("https://poe2db.tw/pob/xYz9"), { site: "poe2db.tw", url: "https://poe2db.tw/pob/xYz9/raw" });
  assert.deepEqual(dari("https://poe2db.tw/us/pob/xYz9"), { site: "poe2db.tw", url: "https://poe2db.tw/pob/xYz9/raw" });
  assert.equal(dari(encodeBuildCode(reference)), null);
  assert.equal(dari(reference), null);
});

test("link lain tidak pernah dibuka", () => {
  for (const text of [
    "https://maxroll.gg/poe2/pob/abc", "https://poe.ninja/poe2/pob/abc", "https://pastebin.com/abc", "http://localhost/abc", "https://pobb.in.evil.example/abc",
    "https://evil.example/https://pobb.in/abc", "https://pobb.in@evil.example/abc", "https://pobb.in:8443/abc", "https://pobb.in/", "https://pobb.in/../abc", "https://pobb.in/a%2f..%2fb", "file:///C:/x.xml",
  ]) assert.throws(() => findBuildLink(text), kode("unknown_link"), text);
});

test("build diunduh sekali, tanpa mengikuti pengalihan", async () => {
  const minta: { url: string; init: RequestInit }[] = [];
  const dengan = (jawab: () => Response | Promise<Response>) => (async (url: string, init: RequestInit) => (minta.push({ url, init }), jawab())) as unknown as typeof fetch;
  assert.equal(await downloadBuild("https://pobb.in/a/raw", dengan(() => new Response("isi"))), "isi");
  assert.equal(minta.length, 1);
  assert.equal(minta[0].init.redirect, "error");
  assert.ok(minta[0].init.signal, "ada batas waktunya");
  assert.equal(minta[0].init.credentials, "omit");
  // Both sites ask programs to say who they are and where to reach them. The owner chose this address.
  assert.match((minta[0].init.headers as Record<string, string>)["User-Agent"], /^asisten-poe2\/\d+\.\d+\.\d+ \(contact: https:\/\/github\.com\/sakeeeeeeee\/asisten-poe2\)$/);

  await assert.rejects(downloadBuild("https://pobb.in/a/raw", dengan(() => new Response("", { status: 404 }))), kode("link_missing"));
  await assert.rejects(downloadBuild("https://pobb.in/a/raw", dengan(() => new Response("", { status: 503 }))), kode("no_internet"));
  await assert.rejects(downloadBuild("https://pobb.in/a/raw", dengan(() => Promise.reject(new TypeError("fetch failed")))), kode("no_internet"));
  // Without an end: only the first part is read.
  let bagian = 0;
  const tanpaAkhir = new ReadableStream({ pull: (c) => (bagian++, c.enqueue(new Uint8Array(1_000_000))) });
  await assert.rejects(downloadBuild("https://pobb.in/a/raw", dengan(() => new Response(tanpaAkhir))), kode("not_a_build_code"));
  assert.ok(bagian < 12, `${bagian} bagian`);
});
