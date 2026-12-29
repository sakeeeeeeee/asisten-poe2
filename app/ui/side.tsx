// The character, next to every screen: what it is worth now, or with the item that is being looked at.
import { type ComponentChildren, Fragment } from "preact";
import { useState } from "preact/hooks";
import { formatDate } from "../core/messages.ts";
import { formatNumber } from "../core/numbers.ts";
import type { CharacterView, Dps, Resist, Stats, View } from "../core/types.ts";
import { api } from "./bridge.ts";
import { LevelBar } from "./changes.tsx";
import { Rolling } from "./motion.tsx";
import { Against, NotAffiliated } from "./parts.tsx";

const RESISTS: Resist[] = ["Fire", "Cold", "Lightning", "Chaos"];
const HITS = ["Physical", ...RESISTS] as const;

/** What the character would be with something that it does not wear. */
export type Trial = { who: string; stats: Stats; dps: Dps };
/** What is open above the screen. */
export type Panel = "characters" | "skill" | "logbook" | "health" | "card" | null;

type SideProps = {
  view: View;
  character: CharacterView;
  trial: Trial | null;
  /** The opening is still in front of it: the numbers roll from nothing when they come into sight. */
  isWaiting: boolean;
  panel: Panel;
  setPanel: (panel: Panel) => void;
  children: ComponentChildren;
};

/** children: the settings of the window. */
export function Side({ view, character, trial, isWaiting, panel, setPanel, children }: SideProps) {
  const { info, skillLabel, weakestHit } = character;
  const { stats, dps } = info;
  const then = trial?.stats ?? stats;
  const [isOpen, setOpen] = useState(false);
  const shown = (value: number) => (isWaiting ? 0 : value);
  const toggle = (name: Exclude<Panel, null>) => {
    setPanel(panel === name ? null : name);
    if (name === "characters" && panel !== name) void api.rescan();
  };
  /** Two columns, or three with a bar in the middle. after: what comes behind the number. */
  const row = (name: ComponentChildren, now: number, later: number, bar?: ComponentChildren, format = formatNumber, after = "") => (
    <div class={later > now ? "up" : later < now ? "down" : undefined}>
      <dt>{name}</dt>{bar ?? <span />}
      <dd>{later !== now && <span class="was">{format(now)}<span class="hidden"> menjadi</span></span>} <Rolling value={shown(later)} format={format} />{after}</dd>
    </div>
  );
  const damage = trial ? trial.dps.value : dps.value;
  const change = trial && damage !== null && dps.value !== null ? Math.sign(Math.round(damage) - Math.round(dps.value)) : 0;
  return (
    <aside class={`side ${isOpen ? "open" : ""}`} aria-label="Karaktermu">
      <h2 class="who">{character.name}</h2>
      <p class="dim what">{trial ? trial.who : `${info.ascendClassName === "None" ? info.className : info.ascendClassName} level ${info.level}`}</p>
      <div class={`dps num ${change > 0 ? "up" : change < 0 ? "down" : ""}`}>
        <strong>{damage === null ? "–" : <Rolling value={shown(damage)} />}</strong>{" "}
        <small>{trial && change !== 0 ? `dari ${formatNumber(dps.value!)} DPS` : "DPS"}</small>
      </div>
      <div class="rest">
        <LevelBar character={character} />
        <p class="small dim follows">
          {character.logbook && (character.logbook.problem ?? "Level dan Act dicatat dari game.")}{" "}
          <button class="link small" aria-expanded={panel === "logbook"} onClick={() => toggle("logbook")}>{character.logbook ? "Atur" : "Catat otomatis dari game"}</button>
        </p>
      </div>
      <p class="rest dim small about">
        {skillLabel === null ? "Build ini belum punya skill."
          : dps.value === null ? `PoB tidak punya angka DPS untuk ${skillLabel}.`
          : dps.kind === "full" ? skillLabel
          : `DPS dihitung untuk skill ${skillLabel}`}{" "}
        {info.skills.length > 1 && <button class="link small" aria-expanded={panel === "skill"} onClick={() => toggle("skill")}>Ganti skill</button>}
        {/* The game rounds up. With an item that is only tried this is not known. */}
        {!trial && info.panelDps !== null && <span>Di panel Skills game: sekitar <b>{formatNumber(Math.ceil(info.panelDps))}</b>. Di sana armour dan resist musuh tidak dihitung.</span>}
      </p>
      <dl class="rows vital num">
        {row("Life", stats.Life, then.Life)}
        {row("Energy Shield", stats.EnergyShield, then.EnergyShield)}
      </dl>
      <h3 class="rest">Resist dibanding batasnya</h3>
      <dl class="rows resist num">
        {RESISTS.map((type) => {
          const [now, later, cap] = [stats[`${type}Resist`], then[`${type}Resist`], info.resistCaps[type]];
          const bar = <span class="bar" aria-hidden="true"><i class={type} style={{ transform: `scaleX(${Math.min(1, Math.max(0, shown(later) / cap))})` }} /></span>;
          return <Fragment key={type}>{row(type, now, later, bar, (value) => `${value < 0 ? "−" : ""}${Math.abs(value)}`, ` / ${cap}%`)}</Fragment>;
        })}
      </dl>
      <h3 class="rest">Pukulan terbesar yang masih bisa ditahan (max hit)</h3>
      <dl class="rest rows num">
        {HITS.map((type) => (
          <Fragment key={type}>{row(<>{type}{type === weakestHit && !trial && <span class="LEWATI"> paling lemah</span>}</>, stats[`${type}MaximumHitTaken`], then[`${type}MaximumHitTaken`])}</Fragment>
        ))}
      </dl>
      <div class="rest set">
        <Against character={character} />
        <p class="dim small">{character.isEdited ? `Diperbarui di aplikasi ini, ${formatDate(character.savedAt)}.` : `Data per ${formatDate(character.savedAt)}.`}</p>
        <div class="row">
          <button class="link" aria-expanded={panel === "card"} onClick={() => toggle("card")}>Kartu karakter</button>
          <button class="link" aria-expanded={panel === "characters"} onClick={() => toggle("characters")}>Ganti karakter</button>
          <button class="link" aria-expanded={panel === "health"} onClick={() => toggle("health")}>Periksa aplikasi</button>
        </div>
        {children}
        <NotAffiliated />
      </div>
      <button class="link small more" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}>Rincian karakter</button>
    </aside>
  );
}

