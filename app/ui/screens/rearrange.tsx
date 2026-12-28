// "Susun ulang", next to the plan: a better place for the points that the character has already.
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { DIRECTION_NAMES } from "../../core/messages.ts";
import { formatNumber } from "../../core/numbers.ts";
import { type Attribute, type CharacterView, DIRECTIONS, type Direction, type PassiveTree, type RearrangeAnswer, type Rearrangement, type TreeNode, type TreeSearch } from "../../core/types.ts";
import { api } from "../bridge.ts";
import { AttributeChoice, Did } from "../changes.tsx";
import { ErrorText, NumbersChange } from "../parts.tsx";

const WRONG: RearrangeAnswer = { ok: false, message: "Ada yang tidak beres di aplikasi ini. Coba lagi." };
const FOR_FOCUS = { sakit: "sakit", seimbang: "dua", tahan: "tahan" } as const;
const ABOUT: Record<Direction, string> = { sakit: "Mencari DPS.", dua: "Mencari DPS dan ketahanan sekaligus.", tahan: "Mencari ketahanan." };

type State = { key: string; search: TreeSearch | null; error: string | null };
export type Rearranging = {
  direction: Direction; setDirection: (direction: Direction) => void;
  search: TreeSearch | null; error: string | null; isRunning: boolean;
  start: (again?: boolean) => void; stop: () => void;
  shown: Rearrangement | null; show: (option: Rearrangement) => void;
};

/** The search goes on only while this asks for more. version: of the character, whose change ends it. */
export function useRearranging(character: CharacterView, version: string): Rearranging {
  const [direction, setDirection] = useState<Direction>(FOR_FOCUS[character.focus]);
  const key = `${version} ${direction}`;
  const [state, setState] = useState<State>({ key, search: null, error: null });
  const [isRunning, setRunning] = useState(false);
  const [chosen, setChosen] = useState<Rearrangement | null>(null);
  /** Another number means that nobody waits for the old answers any more. */
  const turn = useRef(0);
  const stop = () => {
    turn.current++;
    setRunning(false);
  };
  useEffect(() => stop, [key]);
  const start = async (again = false) => {
    const mine = ++turn.current;
    setRunning(true);
    setChosen(null);
    for (let isFirst = true; ; isFirst = false) {
      const answer = await api.rearrange(direction, again && isFirst).catch(() => WRONG);
      if (mine !== turn.current) return;
      setState({ key, search: answer.ok ? answer.search : null, error: answer.ok ? null : answer.message });
      if (!answer.ok || answer.search.isDone) break;
    }
    setRunning(false);
  };
  const { search, error } = state.key === key ? state : { search: null, error: null };
  const options = search?.options ?? [];
  const shown = chosen && options.includes(chosen) ? chosen : (options.at(-1) ?? null);
  return { direction, setDirection, search, error, isRunning, start: (again) => void start(again), stop, shown, show: setChosen };
}

/** What PoB does not count for damage and survival, or only when something is going on, so that nobody loses it without knowing. */
const UNSEEN = /\b(Recently|if you|while|when|against|Stun|Blind|Freeze|Chill|Shock|Ignite|Electrocut|Daze|Movement Speed|Mana|Area|Radius|Duration|Cooldown|Knockback|Pierce|Projectile Speed|Presence|Flask|Charm|Minion|Totem|Aura|Spirit|Reservation|Rage|Endurance|Frenzy|Power Charge)/i;
const count = (n: number) => `${formatNumber(n)} poin`;

export function Rearrange({ rearranging, tree, select }: { rearranging: Rearranging; tree: PassiveTree; select: (id: number) => void }) {
  const { direction, setDirection, search, error, isRunning, start, stop, shown, show } = rearranging;
  return (
    <section aria-label="Susun ulang poin">
      <h2>Susun ulang poinmu</h2>
      <p class="dim small">Jumlah poinnya tetap. Aplikasi mencoba banyak susunan dengan mesin PoB, dan hanya menunjukkan yang DPS dan ketahananmu tidak turun lebih dari 1%.</p>
      <div class="aims" role="group" aria-label="Yang dicari">
        {DIRECTIONS.map((one) => <button key={one} aria-pressed={one === direction} disabled={isRunning} onClick={() => setDirection(one)}>{DIRECTION_NAMES[one]}</button>)}
      </div>
      <p class="dim small">{search?.start && search.start.dps === null ? "PoB tidak punya angka DPS untuk skill-mu, jadi yang dicari ketahanan." : ABOUT[direction]}</p>
      {!isRunning && !search?.isDone && <button class="main" onClick={() => start()}>{search ? "Lanjutkan" : "Cari susunan terbaik"}</button>}
      {isRunning && (
        <div class="seeking">
          <progress max={1} value={search?.part ?? 0} aria-label="Pencarian susunan" />
          <p class="num" role="status">{search?.tried ? `${formatNumber(search.tried)} susunan sudah dihitung…` : "Mengukur setiap passive…"}</p>
          <button onClick={stop}>Berhenti</button>
        </div>
      )}
      <ErrorText>{error}</ErrorText>
      {search?.isDone && !isRunning && (
        <>
          {search.options.length === 0 && (
            <div class="card">
              <b>{search.tried === 0 ? "Belum ada poin yang bisa dipindah" : "Susunanmu sudah bagus"}</b>
              <p>{search.tried === 0 ? "Keystone, soket jewel, ascendancy, dan poin khusus weapon set tidak dipindah." : `Dari ${formatNumber(search.tried)} susunan yang dihitung, tidak ada yang lebih baik minimal 1% tanpa menurunkan yang lain.`}</p>
            </div>
          )}
          {search.options.length > 0 && (
            <div class="directions" role="group" aria-label="Susunan yang ditemukan">
              {search.options.map((option) => (
                <button key={option.drop.join()} class="direction" aria-pressed={option === shown} onClick={() => show(option)}>
                  <b>Pindah {count(option.drop.length)}</b>
                  <NumbersChange start={search.start!} end={option.end} />
                </button>
              ))}
            </div>
          )}
          {shown && <Moves key={shown.drop.join()} option={shown} tree={tree} select={select} />}
          {search.tried > 0 && <div class="row"><button class="link" onClick={() => start(true)}>Cari lebih lama</button><span class="dim small">{formatNumber(search.tried)} susunan sudah dihitung.</span></div>}
          {search.tried > 0 && <p class="dim small">Ini yang terbaik yang ditemukan, belum tentu yang paling tinggi. Keystone tidak diusulkan, karena itu mengubah cara bermainmu.</p>}
        </>
      )}
    </section>
  );
}

function Moves({ option: { drop, take }, tree, select }: { option: Rearrangement; tree: PassiveTree; select: (id: number) => void }) {
  const [attribute, setAttribute] = useState<Attribute | "">("");
  const byId = useMemo(() => new Map(tree.nodes.map((node) => [node.id, node])), [tree]);
  const [lost, won] = [drop, take].map((ids) => ids.map((id) => byId.get(id)!));
  const gained = new Set(won.flatMap(({ stats }) => stats));
  const unseen = [...new Set(lost.flatMap(({ stats, uncounted = [] }) => stats.filter((line) => uncounted.includes(line) || UNSEEN.test(line))))].filter((line) => !gained.has(line));
  const hasChoice = won.some(({ isAttribute }) => isAttribute);
  return (
    <div class="moves-list">
      <h3>1. Kembalikan dulu</h3>
      <Passives nodes={lost} select={select} kind="lost" />
      {unseen.length > 0 && <p class="small TERGANTUNG">Ikut hilang, dan tidak ikut dihitung atau hanya berlaku di keadaan tertentu: {unseen.join("; ")}.</p>}
      <h3>2. Lalu ambil</h3>
      <Passives nodes={won} select={select} kind="won" />
      <p class="dim small">Mengembalikan passive di game memakai gold. PoB tidak punya data jumlahnya, jadi lihat dulu harganya di game. Stun, blind, mana, area, dan Movement Speed tidak masuk nilai.</p>
      <div class="row took">
        {hasChoice && <AttributeChoice value={attribute} onChange={setAttribute} />}
        <Did
          changes={[{ refundAll: drop }, { takeAll: take, ...(attribute ? { attribute } : {}) }]} what={`Memindah ${drop.length} poin passive`}
          isMain isDisabled={hasChoice && !attribute}
        >Sudah kupindah semuanya</Did>
      </div>
    </div>
  );
}

/** In the order for the game. Several small ones of the same kind after each other are one line. */
function Passives({ nodes, select, kind }: { nodes: TreeNode[]; select: (id: number) => void; kind: "lost" | "won" }) {
  const groups: { node: TreeNode; from: number; to: number }[] = [];
  nodes.forEach((node, i) => {
    const last = groups.at(-1);
    if (last && last.node.name === node.name && last.node.stats.join() === node.stats.join()) last.to = i + 1;
    else groups.push({ node, from: i + 1, to: i + 1 });
  });
  return (
    <ol class={`plain passes ${kind}`}>
      {groups.map(({ node: { id, name, kind, stats }, from, to }) => (
        <li key={id}>
          <span class="at dim num">{from === to ? from : `${from}–${to}`}</span>
          <div>
            <button class={`link ${kind === "Notable" ? "named" : ""}`} onClick={() => select(id)}>{name}</button>
            {to > from && <span class="dim small"> {to - from + 1} poin</span>}
            <div class="small">{stats.join(". ")}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}
