// What changed between two versions of a character.
import type { EnemyChoice, Snapshot } from "./types.ts";

export const ENEMY_NAMES: Record<EnemyChoice, string> = { pob: "seperti di PoB", monster: "monster biasa", boss: "boss biasa" };

/** Whether the damage of two versions can be compared: for the same skill, against the same enemy. */
export const isAlike = (a: Snapshot, b: Snapshot) => a.skill === b.skill && a.dps.kind === b.dps.kind && (a.enemy ?? "pob") === (b.enemy ?? "pob");

/** For the player. What an older version did not write down is not called a change. */
export function describeChange(newer: Snapshot, older: Snapshot): string[] {
  const [now, before] = [newer, older].map(({ gear }) => new Map(gear.map((item) => [item.slot, item])));
  const slots = [...new Set([...before.keys(), ...now.keys()])];
  const gear = slots.flatMap((slot) => {
    const [from, to] = [before.get(slot)?.name, now.get(slot)?.name];
    return from === to ? [] : [to === undefined ? `${slot}: ${from} dilepas` : from === undefined ? `${slot}: ${to}` : `${slot}: ${from} → ${to}`];
  });
  const runes = slots.flatMap((slot) => {
    const [from, to] = [before.get(slot), now.get(slot)];
    if (!from?.runes || !to?.runes || from.name !== to.name) return [];
    const change = describeDifference(from.runes, to.runes);
    return change ? [`Rune di ${slot}: ${change}`] : [];
  });
  const points = newer.passivePoints !== undefined && older.passivePoints !== undefined ? newer.passivePoints - older.passivePoints : 0;
  const isSameSkill = newer.skill === older.skill;
  const gems = isSameSkill && newer.gems && older.gems ? describeDifference(older.gems, newer.gems) : "";
  const [enemy, oldEnemy] = [newer.enemy ?? "pob", older.enemy ?? "pob"];
  return [
    ...(newer.level !== older.level ? [`Level ${older.level} → ${newer.level}`] : []),
    ...(points ? [`Passive ${points > 0 ? "+" : "−"}${Math.abs(points)} poin`] : []),
    ...gear, ...runes,
    ...(gems ? [`Support: ${gems}`] : []),
    ...(isSameSkill ? [] : [`Skill yang dihitung: ${older.skill ?? "belum ada"} → ${newer.skill ?? "tidak ada"}`]),
    ...(enemy === oldEnemy ? [] : [`Musuhnya berbeda: ${ENEMY_NAMES[oldEnemy]} → ${ENEMY_NAMES[enemy]}`]),
  ];
}

/** Each name counts as often as it is there: two sockets can have the same rune. */
export function describeDifference(before: string[], after: string[]): string {
  const rest = [...before];
  const added = after.filter((name) => {
    const at = rest.indexOf(name);
    if (at >= 0) rest.splice(at, 1);
    return at < 0;
  });
  return [...added.map((name) => `+ ${name}`), ...rest.map((name) => `− ${name}`)].join(", ");
}
