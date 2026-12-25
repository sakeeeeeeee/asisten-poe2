import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  bundledRules, type CraftRules, isOutdated, isRisky, newestRules, parseRules, ruleFor,
} from "../app/core/craft-rules.ts";

const file = readFileSync(new URL("../app/core/craft-rules.json", import.meta.url), "utf8");
const ubah = (change: (rules: any) => void): string => { const r = JSON.parse(file); change(r); return JSON.stringify(r); };
const aturan = (nama: string) => ruleFor(bundledRules, nama)!;

test("tiap currency mengikuti tabel aturan yang sudah dicek", () => {
  const semua = ["NORMAL", "MAGIC", "RARE", "UNIQUE", "RELIC"];
  const tabel: [string, string, string[], number][] = [
    ["Lesser Essence of the Body", "upgrade-keep", ["MAGIC"], 1],
    ["Essence of the Body", "upgrade-keep", ["MAGIC"], 1],
    ["Greater Essence of Haste", "upgrade-keep", ["MAGIC"], 1],
    ["Perfect Essence of the Body", "replace", ["RARE"], 1],
    ...["Hysteria", "Delirium", "Horror", "Insanity", "the Abyss", "the Breach"].map(
      (n): [string, string, string[], number] => [`Essence of ${n}`, "replace", ["RARE"], 1]),
    ["augment", "socket", semua, 0],
    ["Regal Orb", "upgrade-keep", ["MAGIC"], 1],
    ["Exalted Orb", "add", ["RARE"], 1],
    ["Orb of Alchemy", "upgrade-discard", ["NORMAL", "MAGIC"], 4],
    ["Chaos Orb", "replace", ["RARE"], 1],
    ["Orb of Annulment", "remove", ["MAGIC", "RARE"], 0],
    ["Divine Orb", "reroll", ["MAGIC", "RARE", "UNIQUE", "RELIC"], 0],
    ["Vaal Orb", "corrupt", semua, 0],
  ];
  for (const [nama, action, rarities, adds] of tabel) {
    const r = aturan(nama);
    assert.deepEqual([nama, r.action, r.rarities, r.adds], [nama, action, rarities, adds]);
    assert.equal(r.isGuaranteed, /Essence|augment/.test(nama), nama);
  }
  assert.equal(ruleFor(bundledRules, "Orb of Chance"), null);
});

test("yang bisa merusak item ditentukan dari cara kerjanya", () => {
  for (const nama of ["Perfect Essence of the Body", "Essence of Hysteria", "Chaos Orb", "Orb of Annulment", "Divine Orb", "Vaal Orb"])
    assert.equal(isRisky(aturan(nama), "RARE"), true, nama);
  for (const nama of ["augment", "Lesser Essence of the Body", "Regal Orb", "Exalted Orb"])
    assert.equal(isRisky(aturan(nama), "MAGIC"), false, nama);
  assert.deepEqual([isRisky(aturan("Orb of Alchemy"), "NORMAL"), isRisky(aturan("Orb of Alchemy"), "MAGIC")], [false, true]);
});

test("setiap aturan punya sumber dan teks, file punya patch dan tanggal", () => {
  assert.match(bundledRules.patch, /^\d+\.\d+\.\d+[a-z]?$/);
  assert.match(bundledRules.checked, /^\d{4}-\d\d-\d\d$/);
  for (const rule of bundledRules.rules) {
    assert.match(rule.source, /^https:\/\/poe2db\.tw\/us\/\w+$/);
    assert.ok(rule.text.endsWith("."), rule.resource);
  }
});

test("file yang rusak ditolak dengan alasan", () => {
  const kasus: [string, RegExp][] = [
    ["bukan json", /JSON/], ["[]", /patch/], ["null", /patch/],
    [ubah((r) => delete r.patch), /patch/], [ubah((r) => (r.patch = "terbaru")), /patch/],
    [ubah((r) => (r.checked = "25 Des")), /checked/], [ubah((r) => (r.checked = "2026-13-45")), /checked/],
    [ubah((r) => (r.rules = [])), /rules/], [ubah((r) => (r.rules[2] = null)), /rules\[2\]/],
    [ubah((r) => (r.rules[0].action = "sulap")), /action/], [ubah((r) => (r.rules[0].rarities = ["EPIC"])), /rarities/],
    [ubah((r) => (r.rules[0].rarities = [])), /rarities/], [ubah((r) => (r.rules[0].adds = -1)), /adds/],
    [ubah((r) => (r.rules[0].isGuaranteed = "ya")), /isGuaranteed/], [ubah((r) => (r.rules[0].text = "")), /text/],
    [ubah((r) => (r.rules[0].source = "kata teman")), /source/], [ubah((r) => (r.rules[0].source = "https://poe2db.tw.jahat.com/x")), /source/],
    [ubah((r) => (r.rules[1].resource = "augment")), /resource/],
  ];
  for (const [json, alasan] of kasus)
    assert.throws(() => parseRules(json), (e: any) => e.code === "bad_rules" && alasan.test(e.message), String(alasan));
  assert.deepEqual(parseRules(`\uFEFF${file}`), bundledRules); // Notepad puts this in front
});

test("versi patch dibandingkan dengan benar", () => {
  const cek = (rules: string, game: string) => isOutdated({ ...bundledRules, patch: rules }, game);
  assert.deepEqual([cek("1.0.1", "1.0.2"), cek("1.0.0", "1.0.0c"), cek("1.0.0c", "1.0.1"), cek("1.0.9", "1.0.10")], [true, true, true, true]);
  assert.deepEqual([cek("1.0.1", "1.0.1"), cek("1.0.2", "1.0.1"), cek("1.0.1", "1.0.0c"), cek("1.0.1b", "1.0.1")], [false, false, false, false]);
});

test("aturan impor yang lebih tua tidak dipakai", () => {
  const impor = (checked: string): CraftRules => ({ ...bundledRules, checked, patch: "9.9.9" });
  assert.equal(newestRules(bundledRules, null), bundledRules);
  assert.equal(newestRules(bundledRules, impor("2020-01-01")).patch, bundledRules.patch);
  assert.equal(newestRules(bundledRules, impor("2030-01-01")).patch, "9.9.9");
});
