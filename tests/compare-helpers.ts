import assert from "node:assert/strict";
import { after, before } from "node:test";
import type { BuildInfo, CompareResult } from "../app/core/types.ts";
import type { PobEngine } from "../app/engine/client.ts";
import { fixture, POB_DIR, startEngine } from "./paths.ts";

/** Starts one engine for a test file, and gives what a player can do with it. */
export function useEngine() {
  let engine: PobEngine;
  before(async () => {
    // The real bridge, with "wear" and "save" to do what a player does in PoB's own window.
    engine = await startEngine(POB_DIR, fixture("build-probe.lua"));
  });
  after(() => engine?.stop());

  const call = <T>(method: string, params?: object) => engine.call<T>(method, params);
  const load = (xml: string) => call<BuildInfo>("loadBuild", { xml });
  const compare = (text: string, options: object = {}) => call<CompareResult>("compareItem", { text, ...options });

  /** Loads the build and compares the item with it. */
  async function compareWith(xml: string, text: string, options?: object): Promise<CompareResult> {
    await load(xml);
    return compare(text, options);
  }

  /** The build file that PoB saves after putting the item on. */
  async function wear(xml: string, slot: string, item: string): Promise<string> {
    await load(xml);
    return call<string>("wear", { slot, text: item });
  }

  /** Compares the item and checks every slot against putting it on in PoB, saving, and loading that file. */
  async function cocokkan(xml: string, item: string): Promise<CompareResult> {
    const { stats } = await load(xml);
    const r = await compare(item);
    for (const { slot, before, after } of r.slots) {
      assert.deepEqual(before, stats, `before, ${slot}`);
      assert.deepEqual(after, (await load(await wear(xml, slot, item))).stats, `after, ${slot}`);
    }
    return r;
  }

  return { call, load, compare, compareWith, wear, cocokkan };
}

export const slotNames = (r: CompareResult) => r.slots.map((s) => s.slot).sort();
