// What the log of the game says about a character. The log also holds the chat, so only lines that look exactly like one
// of these become an event, and everything else is dropped at once. The game writes the name of who chats before the
// text, so nobody can write a line that begins like those of the game.

/** at: in milliseconds, by the clock of the computer. */
export type LogEvent = { at: number } & (
  /** The game connects before a character is chosen, so after this it can be another one. */
  | { kind: "login" }
  | { kind: "level"; who: string; className: string; level: number }
  | { kind: "slain"; who: string }
  | { kind: "area"; area: string }
  | { kind: "points"; points: number }
);

const LINE = /^(\d{4})\/(\d\d)\/(\d\d) (\d\d):(\d\d):(\d\d) \d+ [0-9a-f]+ \[\w+ Client \d+\] (.+)$/;

export function readLogLine(line: string): LogEvent | null {
  const [, year, month, day, hour, minute, second, text] = LINE.exec(line) ?? [];
  if (!text) return null;
  const at = new Date(+year, +month - 1, +day, +hour, +minute, +second).getTime();
  const level = /^: (\S+) \(([A-Z][A-Za-z' ]+)\) is now level (\d{1,2}|100)$/.exec(text);
  if (level) return { at, kind: "level", who: level[1], className: level[2], level: Number(level[3]) };
  const slain = /^: (\S+) has been slain\.$/.exec(text);
  if (slain) return { at, kind: "slain", who: slain[1] };
  const points = /^: You have received (\d{1,2}|a) Passive Skill Points?\.$/.exec(text);
  if (points) return { at, kind: "points", points: points[1] === "a" ? 1 : Number(points[1]) };
  const area = /^Generating level \d+ area "(\w+)" with seed \d+$/.exec(text);
  if (area) return { at, kind: "area", area: area[1] };
  return text.startsWith("Async connecting to ") ? { at, kind: "login" } : null;
}

/** 1 to 6, or 7 for the maps of the endgame, like the app counts them. null: the area says nothing about it. The names are
 * those of WorldAreas.lua in PoB. */
export function actOf(area: string): number | null {
  const act = /^G([1-6])_/.exec(area);
  if (act) return Number(act[1]);
  return /^Map(?!Hideout)[A-Z]/.test(area) ? 7 : null;
}

/** One who gained a level while the player was there. */
export type LogPlayer = { who: string; className: string; level: number; at: number };

/** The likeliest first: of the class of the character, then the closest level, then the last one seen. classNames: also the ascendancy. */
export function listPlayers(events: LogEvent[], classNames: string[], level: number): LogPlayer[] {
  const players = new Map<string, LogPlayer>();
  for (const event of events) if (event.kind === "level") players.set(event.who, { who: event.who, className: event.className, level: event.level, at: event.at });
  const rank = (player: LogPlayer) => (classNames.includes(player.className) ? 0 : 1000) + Math.abs(player.level - level);
  return [...players.values()].sort((a, b) => rank(a) - rank(b) || b.at - a.at);
}

export type Progress = {
  /** What is new, or null. */
  level: number | null; act: number | null;
  /** All that quests gave to this character, as far as the log goes back. */
  questPoints: number;
  /** The last thing that is in this, to go on from. */
  readTo: number;
};

/** What the log says about `who` after `after`. until: what comes later waits. */
export function progressOf(events: LogEvent[], who: string, after: number, until = Infinity): Progress {
  const known = events.filter(({ at }) => at <= until);
  // An area does not say whose it is. When nobody else is in the log, it can only be this character.
  const isAlone = known.every((event) => event.kind !== "level" || event.who === who);
  const sessions: LogEvent[][] = [[]];
  for (const event of known) {
    if (event.kind === "login") sessions.push([]);
    else sessions.at(-1)!.push(event);
  }
  // The name can be used again for a new character.
  const first = sessions.findLastIndex((session) => session.some((event) => event.kind === "level" && event.who === who && event.level === 2));
  const own = sessions.slice(Math.max(0, first)).flatMap((session) => {
    const names = new Set(session.flatMap((event) => ("who" in event ? [event.who] : [])));
    return names.has(who) || (names.size === 0 && isAlone) ? session.filter((event) => !("who" in event) || event.who === who) : [];
  });
  const isNew = own.filter(({ at }) => at > after);
  const acts = isNew.flatMap((event) => (event.kind === "area" ? (actOf(event.area) ?? []) : []));
  return {
    level: isNew.findLast((event) => event.kind === "level")?.level ?? null,
    act: acts.length > 0 ? Math.max(...acts) : null,
    questPoints: own.reduce((sum, event) => sum + (event.kind === "points" ? event.points : 0), 0),
    readTo: isNew.reduce((last, { at }) => Math.max(last, at), after),
  };
}
