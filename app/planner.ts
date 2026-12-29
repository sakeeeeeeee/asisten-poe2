// Looks around in the passive tree for the character that is open: what is worth taking, and which ways there are to go.
// Keeps what it found until the character changes.
import { measureAround, planOne, planRoutes } from "./core/build-plan.ts";
import { AppError } from "./core/errors.ts";
import { round1 } from "./core/numbers.ts";
import { dependents, type Graph, makeGraph, pathTo } from "./core/passive-tree.ts";
import type { Around, BuildInfo, Direction, Inspected, LevelUpTrial, PassiveTree, Route, TreePassive, TreeSearch } from "./core/types.ts";
import { followPlan } from "./crafts.ts";
import type { EngineService } from "./engine/service.ts";
import { Forecasting } from "./forecasting.ts";
import { Rearranging } from "./rearranging.ts";

export class RoutePlanner {
  readonly #service: EngineService;
  #info: BuildInfo | null = null;
  readonly #found = new Map<string, Promise<unknown>>();

  constructor(service: EngineService) {
    this.#service = service;
  }

  tree(info: BuildInfo): Promise<PassiveTree> {
    return this.#once(info, "tree", () => this.#service.passiveTree());
  }

  around(info: BuildInfo): Promise<Around> {
    return this.#once(info, "around", async () => followPlan(measureAround(await this.tree(info)), this.#try));
  }

  routes(info: BuildInfo, points: number): Promise<Route[]> {
    return this.#once(info, `routes ${points}`, async () => followPlan(planRoutes(await this.tree(info), await this.around(info), points), this.#try));
  }

  /** Looks a little further for a better place for the points. again: goes on from the best when it was over. */
  async rearrange(info: BuildInfo, direction: Direction, again: boolean, inspect: (xml: string) => Promise<Inspected>): Promise<TreeSearch> {
    const search = await this.#once(info, `rearrange ${direction}`, async () => new Rearranging(this.#service, await this.tree(info), direction, inspect));
    return search.advance(again);
  }

  /** Takes the character a few levels further, with the gear of now and the passives of this direction. */
  async forecast(info: BuildInfo, direction: Direction): ReturnType<Forecasting["advance"]> {
    const plan = async (points: number) => (await followPlan(planOne(await this.tree(info), await this.around(info), direction, points), this.#try))?.steps.flatMap(({ nodes }) => nodes) ?? [];
    const forecasting = await this.#once(info, `forecast ${direction}`, async () => new Forecasting(this.#service, { direction, level: info.level, gem: info.mainSkill, plan }));
    return forecasting.advance();
  }

  /** What one passive would do with everything on the way to it, or what goes when it is given back.
   * planned: the way goes through these where that makes no difference. */
  async tryPassive(info: BuildInfo, id: number, planned: ReadonlySet<number>): Promise<TreePassive> {
    const [tree, graph] = await Promise.all([this.tree(info), this.#graph(info)]);
    const node = graph.nodes.get(id);
    if (!node || node.kind === "ClassStart" || node.kind === "AscendClassStart") throw new AppError("bad_params", `no such passive: ${id}`);
    const taken = tree.taken.map((one) => one.id);
    const isTaken = taken.includes(id);
    const nodes = isTaken ? dependents(graph, taken, id) : (pathTo(graph, taken, id, planned) ?? []);
    const [result] = nodes.length > 0 ? await this.#service.tryLevelUp([isTaken ? { refund: id } : { nodes }]) : [];
    const change = (before: number | null, after: number | null) => (before ? round1(((after ?? 0) / before - 1) * 100) : null);
    const isKnown = result !== undefined && !("error" in result);
    return {
      id, isTaken, nodes, hasAttributes: !isTaken && nodes.some((one) => graph.nodes.get(one)!.isAttribute),
      dps: isKnown ? change(result.dps.before.value, result.dps.after.value) : null, toughness: isKnown ? change(result.ehp.before, result.ehp.after) : null,
    };
  }

  #graph(info: BuildInfo): Promise<Graph> {
    return this.#once(info, "graph", async () => makeGraph(await this.tree(info)));
  }

  /** The player is waiting for it, so it goes before what the app does by itself. */
  readonly #try = (trials: LevelUpTrial[]) => this.#service.tryLevelUp(trials);

  #once<T>(info: BuildInfo, what: string, work: () => Promise<T>): Promise<T> {
    if (this.#info !== info) {
      this.#info = info;
      this.#found.clear();
    }
    const known = this.#found.get(what) as Promise<T> | undefined;
    if (known) return known;
    const found = work();
    this.#found.set(what, found);
    // What failed is tried again the next time.
    found.catch(() => this.#found.get(what) === found && this.#found.delete(what));
    return found;
  }
}
