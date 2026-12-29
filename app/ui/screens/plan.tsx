// The first part of Naik level: the passive tree, and the way that the player goes in it.
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { DIRECTION_NAMES } from "../../core/messages.ts";
import { formatNumber, percent } from "../../core/numbers.ts";
import { makeGraph, reach } from "../../core/passive-tree.ts";
import { type CharacterView, type Direction, type ExploreAnswer, PLAN_POINTS, type PassiveAnswer, type PlanView, type Route, type TreeAnswer, type TreeNode } from "../../core/types.ts";
import { api } from "../bridge.ts";
import { Did, Took } from "../changes.tsx";
import { Dots, ErrorText, NumbersChange, useAnswer } from "../parts.tsx";
import { LIGHTS } from "../passives/draw.ts";
import { TreeView } from "../passives/tree-view.tsx";
import { FuturePanel, useFuture } from "./future.tsx";
import { Rearrange, useRearranging } from "./rearrange.tsx";

const ABOUT: Record<Direction, string> = {
  sakit: "Setiap poin dipilih untuk DPS.", dua: "DPS dan ketahanan naik bersama.", tahan: "Setiap poin dipilih untuk ketahanan.",
};
const MODES = { next: "Poin berikutnya", move: "Susun ulang", later: "Mesin waktu" };
const WRONG = { ok: false as const, message: "Ada yang tidak beres di aplikasi ini. Coba lagi." };

/** The last answer to a question that is asked again when `key` changes. isBusy: it belongs to the key before. */
function useAsked<T>(key: string | null, ask: () => Promise<T>, wrong: T): { answer: T | null; isBusy: boolean } {
  const [state, setState] = useState<{ key: string; answer: T } | null>(null);
  useEffect(() => {
    if (key === null) return;
    let isCurrent = true;
    const show = (answer: T) => isCurrent && setState({ key, answer });
    ask().then(show, () => show(wrong));
    return () => void (isCurrent = false);
  }, [key]);
  return { answer: state?.answer ?? null, isBusy: key !== null && state?.key !== key };
}

export function PlanPart({ character }: { character: CharacterView }) {
  const { plan } = character;
  const version = JSON.stringify([character.id, character.savedAt, character.skill, character.enemy]);
  const isFinished = plan !== null && plan.steps.every(({ isDone }) => isDone);
  const [isChoosing, setChoosing] = useState(false);
  const [points, setPoints] = useState<number>(plan?.points && (PLAN_POINTS as readonly number[]).includes(plan.points) ? plan.points : 20);
  const [looked, setLooked] = useState<Direction | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [goal, setGoal] = useState<{ ids: number[] } | null>(null);
  const [query, setQuery] = useState("");
  /** next: for the points that are to come, move: for those that are taken, later: the levels ahead. */
  const [mode, setMode] = useState<keyof typeof MODES>("next");
  const isMoving = mode === "move";
  const rearranging = useRearranging(character, version);
  const future = useFuture(character, version, mode === "later");
  const isAsking = !plan || isFinished || isChoosing;

  const { answer: treeAnswer } = useAsked<TreeAnswer>(version, () => api.passiveTree(), WRONG);
  const tree = treeAnswer?.ok ? treeAnswer.tree : null;
  const { answer: explored, isBusy } = useAsked<ExploreAnswer>(`${version} ${isAsking ? points : ""}`, () => api.exploreTree(isAsking ? points : null), WRONG);
  const routes = isAsking && explored?.ok ? explored.routes : null;
  const shown = routes?.find(({ direction }) => direction === looked) ?? routes?.find(({ direction }) => direction === "dua") ?? routes?.[0];

  const steps = isAsking ? shown?.steps : plan!.steps;
  const move = isMoving ? rearranging.shown : null;
  const route = useMemo(() => {
    if (isMoving) return (move?.take ?? []).map((id, i) => ({ id: tree!.nodes.find((node) => node.id === id)!.kind === "Notable" ? id : -1, nodes: [id], number: i + 1 }));
    // The number of a notable is the level at which it is there.
    if (mode === "later") return future.nodes.map((id, i) => ({ id: tree!.nodes.find((node) => node.id === id)!.kind === "Notable" ? id : -1, nodes: [id], number: character.info.level + i + 1 }));
    return (steps ?? []).map(({ id, nodes }, i) => ({ id, nodes, number: i + 1 })).filter(({ nodes }) => nodes.length > 0);
  }, [steps, mode, move, future.nodes.length, future.result]);
  const dropped = useMemo(() => new Set(move?.drop), [move]);
  const trying = isMoving && rearranging.isRunning ? rearranging.search?.trying : undefined;
  // While points move, only that lights up.
  const worth = useMemo(() => (explored?.ok && mode === "next" ? explored.worth : []), [explored, mode]);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = useMemo(() => (tree && words.length > 0 ? tree.nodes.filter((node) => isMatch(node, words)) : null), [tree, words.join(" ")]);
  const matches = useMemo(() => found && new Set(found.map(({ id }) => id)), [found]);
  // What was found is above everything else.
  const guide = useRef<HTMLDivElement>(null);
  useEffect(() => guide.current?.scrollTo(0, 0), [matches, isAsking, mode]);
  const go = (ids: number[]) => setGoal({ ids });
  // Both what goes and what comes in its place.
  useEffect(() => {
    if (move) go([...move.drop, ...move.take]);
  }, [move]);
  const select = (id: number | null) => {
    setSelected(id);
    if (id !== null) go([id]);
  };

  if (treeAnswer && !treeAnswer.ok) return <ErrorText>{treeAnswer.message}</ErrorText>;
  if (!tree) return <div class="card" role="status"><b>Membuka passive tree…</b></div>;
  const node = tree.nodes.find(({ id }) => id === selected);
  return (
    <div class="forest" aria-busy={isBusy} data-testid="pohon">
      <TreeView owner={character.id} tree={tree} worth={worth} route={route} dropped={dropped} trying={trying} matches={matches} selected={selected} onSelect={setSelected} goal={goal}>
        <label class="seek"><span class="hidden">Cari passive di pohon</span>
          <input value={query} spellcheck={false} placeholder="Cari passive, misalnya cold" onInput={(e) => setQuery(e.currentTarget.value)} />
        </label>
        <ul class="legend small">
          {(isMoving ? ([["own", "Punyamu dan yang baru"], ["lost", "Dikembalikan"]] as const) : mode === "later" ? ([["own", "Punyamu, dan yang akan kamu ambil di level itu"]] as const) : ([["own", "Punyamu dan rencana"], ["damage", "Menambah DPS"], ["survival", "Menambah ketahanan"]] as const)).map(([light, text]) => <li key={light}><i style={{ background: LIGHTS[light] }} />{text}</li>)}
        </ul>
        {node && <About key={`${node.id} ${version}`} node={node} plan={isAsking || mode !== "next" ? null : plan} onClose={() => setSelected(null)} />}
      </TreeView>
      <div class="beside" ref={guide}>
        {found && <Found found={found} tree={tree} select={select} />}
        <div class="row parts" role="group" aria-label="Untuk poin yang mana">
          {(Object.keys(MODES) as (keyof typeof MODES)[]).map((one) => (
            <button key={one} class="link" aria-pressed={one === mode} onClick={() => {
              if (one !== "move") rearranging.stop();
              setMode(one);
            }}>{MODES[one]}</button>
          ))}
        </div>
        {isMoving ? <Rearrange rearranging={rearranging} tree={tree} select={select} /> : mode === "later" ? <FuturePanel future={future} name={character.name} /> : isAsking ? (
          <Directions
            explored={explored} isBusy={isBusy} shown={shown ?? null} points={points} setPoints={setPoints} isFinished={isFinished}
            look={(route) => {
              setLooked(route.direction);
              go(route.steps.flatMap(({ nodes }) => nodes));
            }}
            onChosen={() => setChoosing(false)} onCancel={isChoosing && !isFinished ? () => setChoosing(false) : undefined}
          />
        ) : <Steps plan={plan!} tree={tree} select={select} change={() => setChoosing(true)} />}
      </div>
    </div>
  );
}

const isMatch = ({ kind, name, stats }: TreeNode, words: string[]) => {
  const text = `${name}\n${stats.join("\n")}`.toLowerCase();
  return !kind.endsWith("Start") && words.every((word) => text.includes(word));
};

const KIND_NAMES: Partial<Record<TreeNode["kind"], string>> = { Notable: "notable", Keystone: "keystone", Socket: "soket jewel" };
const MOST_FOUND = 8;

/** The same as what lights up in the tree, for who does not use the mouse. The closest first. */
function Found({ found, tree, select }: { found: TreeNode[]; tree: NonNullable<Extract<TreeAnswer, { ok: true }>["tree"]>; select: (id: number) => void }) {
  const ways = useMemo(() => reach(makeGraph(tree), tree.taken.map(({ id }) => id), Infinity), [tree]);
  const taken = new Set(tree.taken.map(({ id }) => id));
  const far = ({ id }: TreeNode) => (taken.has(id) ? 0 : (ways.get(id)?.points ?? Infinity));
  const isBig = ({ kind }: TreeNode) => Number(kind !== "Normal");
  const closest = [...found].sort((a, b) => Number(taken.has(a.id)) - Number(taken.has(b.id)) || isBig(b) - isBig(a) || far(a) - far(b)).slice(0, MOST_FOUND);
  return (
    <section aria-label="Hasil pencarian">
      <h2>{found.length === 0 ? "Tidak ada yang cocok" : `${formatNumber(found.length)} passive cocok`}</h2>
      {found.length === 0 && <p class="dim small">Pakai kata bahasa Inggris seperti di game, misalnya “attack speed”.</p>}
      <ul class="plain">
        {closest.map((node) => (
          <li key={node.id}><button class="link" onClick={() => select(node.id)}>{node.name}</button> <span class="dim small">
            {[KIND_NAMES[node.kind], taken.has(node.id) ? "sudah kamu punya" : far(node) === Infinity ? "belum bisa dijangkau" : `${far(node)} poin`].filter(Boolean).join(", ")}
          </span></li>
        ))}
      </ul>
    </section>
  );
}

type DirectionsProps = {
  explored: ExploreAnswer | null;
  isBusy: boolean;
  shown: Route | null;
  points: number;
  setPoints: (points: number) => void;
  isFinished: boolean;
  look: (route: Route) => void;
  onChosen: () => void;
  onCancel?: () => void;
};

function Directions({ explored, isBusy, shown, points, setPoints, isFinished, look, onChosen, onCancel }: DirectionsProps) {
  const [error, run, isSaving] = useAnswer();
  const routes = explored?.ok ? explored.routes : null;
  return (
    <section aria-label="Pilih arah">
      {isFinished && <p role="status"><b>Rencanamu selesai.</b> Pilih arah untuk poin berikutnya.</p>}
      <div class="row"><h2>Pilih arah</h2>
        <label class="row end small dim">untuk
          <select value={points} onChange={(e) => setPoints(Number(e.currentTarget.value))}>{PLAN_POINTS.map((n) => <option key={n} value={n}>{n} poin</option>)}</select>
        </label>
      </div>
      <p class="dim small">Dihitung dengan skill, gear, gem, dan level kamu sekarang. Ketahanan adalah EHP dari PoB, yang ikut menghitung evasion.</p>
      {isBusy && <p class="dim small" role="status">Menghitung arah untuk karaktermu…</p>}
      {explored && !explored.ok && <ErrorText>{explored.message}</ErrorText>}
      {routes?.length === 0 && !isBusy && <div class="card"><b>Tidak ada arah yang menaikkan karaktermu</b><p>Passive di dekatmu tidak mengubah DPS atau ketahananmu. Pilih dulu skill utamamu, atau lihat pohonnya sendiri.</p></div>}
      {routes && routes.length > 0 && explored?.ok && (
        <div class="directions" aria-busy={isBusy}>
          {routes.map((route) => (
            <button key={route.direction} class="direction" aria-pressed={route === shown} onClick={() => look(route)}>
              <b>{DIRECTION_NAMES[route.direction]}</b>
              <NumbersChange start={explored.start!} end={route.end} />
              <span class="small">{ABOUT[route.direction]}</span>
              <span class="dim small">Lewat {route.steps.filter(({ kind }) => kind === "Notable").map(({ name }) => name).join(", ") || "passive kecil saja"}.</span>
            </button>
          ))}
        </div>
      )}
      <div class="row confirm">
        {shown && <button class="main" disabled={isBusy || isSaving} onClick={async () => (await run(() => api.choosePlan(shown.direction, points))) && onChosen()}>
          {isSaving ? "Menyimpan…" : `Pakai arah ${DIRECTION_NAMES[shown.direction]}`}
        </button>}
        {onCancel && <button onClick={onCancel}>Batal</button>}
      </div>
      {routes && routes.length > 0 && <p class="dim small">Pilihan yang kalah di DPS dan ketahanan tidak ditampilkan. Item juga ikut dinilai menurut arah yang kamu pilih.</p>}
      <ErrorText>{error}</ErrorText>
    </section>
  );
}

function Steps({ plan, tree, select, change }: { plan: PlanView; tree: NonNullable<Extract<TreeAnswer, { ok: true }>["tree"]>; select: (id: number) => void; change: () => void }) {
  const { direction, points, taken, steps, start, end, isUpdating } = plan;
  const [error, run, isBusy] = useAnswer();
  const [saved, setSaved] = useState<string | null>(null);
  const next = steps.findIndex(({ isDone }) => !isDone);
  const nameOf = (id: number) => tree.nodes.find((node) => node.id === id)?.name ?? "";
  const isAttribute = (ids: number[]) => ids.some((id) => tree.nodes.find((node) => node.id === id)?.isAttribute);
  return (
    <section aria-label="Rencanamu">
      <div class="row"><h2>{DIRECTION_NAMES[direction]}</h2><button class="link end" onClick={change}>Ganti arah</button></div>
      <p class="dim small num">{taken} dari {points} poin. {isUpdating && <span role="status">Menghitung ulang sisanya…</span>}</p>
      <NumbersChange start={start} end={end} />
      <ol class="steps-ahead">
        {steps.map(({ id, name, kind, nodes, stats, dps, ehp, isDone }, i) => {
          const before = i === 0 ? start : steps[i - 1];
          const changes = [
            ...(dps !== null && before.dps !== null && Math.round(dps) !== Math.round(before.dps) ? [`DPS ${formatNumber(before.dps)} → ${formatNumber(dps)}`] : []),
            ...(Math.round(ehp) !== Math.round(before.ehp) ? [`Ketahanan ${formatNumber(before.ehp)} → ${formatNumber(ehp)}`] : []),
          ];
          return (
            <li key={id} class={isDone ? "done" : i === next ? "next" : undefined} aria-current={i === next ? "step" : undefined}>
              <span class="no" aria-hidden="true">{isDone ? "✓" : i + 1}</span>
              <div>
                <button class={`link ${kind === "Notable" ? "named" : ""}`} onClick={() => select(id)}>{name}</button>
                {" "}<span class="dim small">{isDone ? "sudah kamu ambil" : `${nodes.length} poin`}</span>
                {!isDone && <div class="small">{stats.join(". ")}</div>}
                {!isDone && changes.length > 0 && <div class="small up num">{changes.join(", ")}</div>}
                {i === next && (
                  <>
                    <Took passive={{ id, name, points: nodes.length, hasAttributes: isAttribute(nodes) }} nodes={nodes} />
                    {nodes.length > 1 && !isAttribute(nodes.slice(0, 1)) && (
                      <div class="row"><Did isLink changes={[{ takeAll: nodes.slice(0, 1) }]} what={`Passive ${nameOf(nodes[0])}, 1 poin menuju ${name}`}>Baru 1 poin: {nameOf(nodes[0])}</Did></div>
                    )}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <div class="row">
        <button disabled={isBusy} onClick={() => run(async () => {
          setSaved(null);
          const answer = await api.saveBuild("plan");
          if (answer.ok && answer.path) setSaved(answer.path);
          return answer;
        })}>Simpan untuk game (.build)…</button>
        <button class="link" disabled={isBusy} onClick={() => run(() => api.choosePlan(null, points))}>Hapus rencana</button>
      </div>
      {saved && (
        <div role="status">
          <p class="small path">Tersimpan: {saved}</p>
          <ol class="how">
            <li>Berkasnya tidak perlu dibuka. Di game, tekan <b>P</b> untuk membuka passive tree.</li>
            <li>Di kiri atas, pilih build yang namanya berakhiran “rencana”. Jalurnya lalu ditandai di pohon.</li>
          </ol>
        </div>
      )}
      <ErrorText>{error}</ErrorText>
    </section>
  );
}

/** What the player clicked at in the tree. */
function About({ node, plan, onClose }: { node: TreeNode; plan: PlanView | null; onClose: () => void }) {
  const { answer } = useAsked<PassiveAnswer>(String(node.id), () => api.tryPassive(node.id), WRONG);
  const step = plan ? plan.steps.findIndex(({ nodes }) => nodes.includes(node.id)) : -1;
  const passive = answer?.ok ? answer.passive : null;
  const { id, name, kind, stats, uncounted } = node;
  const effects = passive ? [...(passive.dps ? [`DPS ${percent(passive.dps)}`] : []), ...(passive.toughness ? [`${passive.dps ? "ketahanan" : "Ketahanan"} ${percent(passive.toughness)}`] : [])].join(", ") : "";
  return (
    <aside class="about-passive" aria-label={name}>
      <div class="row"><h3>{name}</h3><button class="link end" aria-label={`Tutup ${name}`} onClick={onClose}>Tutup</button></div>
      <p class="dim small">{[KIND_NAMES[kind] ?? "passive kecil", node.ascendancy, step >= 0 && `langkah ${step + 1} di rencanamu`].filter(Boolean).join(", ")}</p>
      <ul class="plain">{stats.map((line) => <li key={line}>{line}</li>)}</ul>
      {!answer && <p class="dim small" role="status">Menghitung…</p>}
      {answer && !answer.ok && <ErrorText>{answer.message}</ErrorText>}
      {passive && passive.nodes.length > 0 && (
        <>
          <p class="num">{passive.isTaken ? <>{passive.nodes.length > 1 ? `Dikembalikan bersama ${passive.nodes.length - 1} passive lain` : "Sudah kamu punya"}{effects && `. Tanpa ini: ${effects}`}.</>
            : <span class="row"><Dots points={Math.min(12, passive.nodes.length)} />{passive.nodes.length} poin dari sini</span>}</p>
          {!passive.isTaken && <p class={`num ${(passive.dps ?? 0) > 0 || (passive.toughness ?? 0) > 0 ? "up" : "dim"}`}>{effects ? `${effects}, dengan semua di jalurnya` : "Tidak mengubah DPS atau ketahanan di hitungan PoB"}.</p>}
        </>
      )}
      {uncounted && <p class="small TERGANTUNG">Belum dihitung PoB: {uncounted.join("; ")}</p>}
      {passive && passive.nodes.length === 0 && <p class="dim small">Belum bisa diambil karaktermu sekarang.</p>}
      {passive && !passive.isTaken && passive.nodes.length > 0 && <Took passive={{ id, name, points: passive.nodes.length, hasAttributes: passive.hasAttributes }} nodes={passive.nodes} />}
      {passive?.isTaken && <div class="row took"><Did changes={[{ refund: id }]} what={`Mengembalikan ${name}, ${passive.nodes.length} poin`} label={`Sudah kukembalikan ${name}`}>Sudah kukembalikan</Did></div>}
    </aside>
  );
}
