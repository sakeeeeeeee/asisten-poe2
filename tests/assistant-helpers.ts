import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, before } from "node:test";
import { Assistant } from "../app/assistant.ts";
import type { Answer, Resources, View } from "../app/core/types.ts";
import { reference, referensi } from "./fixtures/builds.ts";
import { BRIDGE, POB_DIR, POBHOST } from "./paths.ts";

export const TERPASANG = "Path of Building Community (PoE2)";

/** A made-up computer of a player, in a temporary folder that is removed after the tests of the file. */
export class Komputer {
  readonly root: string;
  readonly appData: string;
  readonly documents: string;
  readonly dataDir: string;
  readonly pobDir: string;
  /** The PoB that came with the app, or null for an app without one. */
  bundled: string | null = null;

  constructor(root: string) {
    this.root = root;
    this.appData = join(root, "Roaming");
    this.documents = join(root, "Dokumen é");
    this.dataDir = join(this.appData, "Asisten PoE2");
    this.pobDir = join(this.appData, TERPASANG);
  }

  /** Installs the real PoB, as a link. */
  async pasangPob() {
    await mkdir(this.appData, { recursive: true });
    await symlink(POB_DIR, this.pobDir, "junction");
  }

  buildPath = (name: string) => join(this.documents, "Path of Building (PoE2)", "Builds", `${name}.xml`);

  /** As if the app has copied and tried out this PoB before, which takes some seconds. */
  async sudahDiuji() {
    await mkdir(join(this.dataDir, "pob"), { recursive: true });
    await symlink(POB_DIR, join(this.dataDir, "pob", "0.28.1"), "junction");
  }

  /** Saves a build like PoB does. */
  async simpan(name: string, xml: string) {
    await mkdir(join(this.buildPath(name), ".."), { recursive: true });
    await writeFile(this.buildPath(name), xml);
  }
}

/** For one test file: computers and apps that are cleaned up at the end. */
export function useKomputer() {
  let root: string;
  const apps: Assistant[] = [];
  before(async () => (root = await mkdtemp(join(tmpdir(), "asisten é "))));
  afterEach(() => Promise.all(apps.splice(0).map((app) => app.close())));
  after(() => rm(root, { recursive: true, force: true, maxRetries: 5 }));

  let count = 0;
  const komputerBaru = async () => {
    const k = new Komputer(join(root, `komputer ${++count}`));
    await k.sudahDiuji();
    return k;
  };
  const buka = async (k: Komputer, options: Pick<Parameters<typeof Assistant.start>[0], "fetch" | "logs"> = {}) => {
    const app = await Assistant.start({
      dataDir: k.dataDir, appData: k.appData, documents: k.documents, programDir: join(k.root, "program"), bundled: k.bundled,
      host: POBHOST, script: BRIDGE, reference: { xml: reference, item: referensi.item },
      watch: { intervalMs: 50, stableMs: 100 }, ...options,
    });
    apps.push(app);
    return app;
  };
  /** A player who has done the setup with this build, and Ice Strike as the main skill. */
  const siap = async (xml: string, options: { fetch?: typeof fetch } = {}) => {
    const k = await komputerBaru();
    await k.pasangPob();
    await k.simpan("monk", xml);
    const app = await buka(k, options);
    await app.ready;
    await app.addCharacter(k.buildPath("monk"));
    await app.confirmSkill({ kind: "skill", name: "Ice Strike", nth: 1 });
    await app.idle();
    return { k, app };
  };
  return { komputerBaru, buka, siap };
}

/** Makes the resources exactly these, one by one like the player does. */
export async function isiResource(app: Assistant, currency: Resources["currency"], items: Resources["items"] = [], league = ""): Promise<Answer> {
  const mau = new Map<string, number>([...Object.entries(currency), ...items.map((i): [string, number] => [i.name, i.count])]);
  const ada = [...Object.keys(app.view.resources.currency), ...app.view.resources.items.map((i) => i.name)];
  for (const name of ada.filter((n) => !mau.has(n))) await app.setCount(league, name, null);
  for (const [name, count] of mau) {
    const jawaban = await app.setCount(league, name, count);
    if (!jawaban.ok) return jawaban;
  }
  return { ok: true };
}

/** Resolves when the view is as expected. */
export async function sampai(app: Assistant, isReached: (view: View) => boolean, limit = 20_000): Promise<View> {
  if (isReached(app.view)) return app.view;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`tidak tercapai: ${JSON.stringify(app.view).slice(0, 1500)}`)), limit);
    const stop = app.onChange((view) => {
      if (!isReached(view)) return;
      clearTimeout(timer);
      stop();
      resolve(view);
    });
  });
}

/** SHA-256 of every file below the folder, by path. */
export async function hashFiles(dir: string): Promise<Record<string, string>> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const files = entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort();
  return Object.fromEntries(await Promise.all(files.map(async (path) =>
    [path, createHash("sha256").update(await readFile(path)).digest("hex")])));
}
