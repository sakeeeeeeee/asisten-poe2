import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateSync } from "node:zlib";
import { formatNumber, percent } from "../app/core/numbers.ts";
import { decodeBuildCode } from "../app/core/build-code.ts";
import { looksLikeItem } from "../app/core/item-text.ts";
import { reference } from "./fixtures/builds.ts";
import { belumBisaDipakai, flask, ringFire30 } from "./fixtures/items.ts";

test("teks item dikenali", () => {
  for (const text of [ringFire30, ringFire30.replaceAll("\n", "\r\n"), `\n${ringFire30}`, flask, belumBisaDipakai(ringFire30)])
    assert.ok(looksLikeItem(text));
  for (const text of ["", "halo", "Item Class: Rings", `catatan rahasia\n${ringFire30}`, "Rarity: Rare\nCinder Coil"])
    assert.ok(!looksLikeItem(text), text);
});

test("kode build dibuka", () => {
  const code = deflateSync(reference).toString("base64").replaceAll("+", "-").replaceAll("/", "_");
  assert.equal(decodeBuildCode(code), reference);
  assert.equal(decodeBuildCode(`  ${code.slice(0, 80)}\r\n${code.slice(80)}\n`), reference);
  const bukanBuild = deflateSync("<halo/>").toString("base64");
  for (const salah of ["", "halo dunia", "https://pobb.in/abc", code.slice(0, 200), bukanBuild])
    assert.throws(() => decodeBuildCode(salah), { code: "not_a_build_code" }, salah.slice(0, 20));
});

test("angka ditulis dengan cara Indonesia", () => {
  assert.deepEqual([5.21, -0.64, 0, -0.04, 100].map(percent), ["+5,2%", "−0,6%", "0,0%", "0,0%", "+100,0%"]);
  assert.deepEqual([52.492, 1234.5, 0, 3.44, 1e308].map(formatNumber), ["52", "1.235", "0", "3,4", "tak terbatas"]);
});
