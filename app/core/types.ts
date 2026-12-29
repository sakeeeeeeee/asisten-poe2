// Types that the engine, the rules and the screens share.
import type { LogPlayer } from "./game-log.ts";

/** What the engine sends for infinite, because JSON has no word for it. */
export const INFINITE = 1e308;

/** Numbers under PoB's own names. What PoB does not calculate is 0, and infinite is 1e308. */
export type Stats = Record<
  | "Life" | "EnergyShield" | "FireResist" | "ColdResist" | "LightningResist" | "ChaosResist"
  | "PhysicalMaximumHitTaken" | "FireMaximumHitTaken" | "ColdMaximumHitTaken"
  | "LightningMaximumHitTaken" | "ChaosMaximumHitTaken" | "CombinedDPS" | "FullDPS",
  number
>;

/** nth counts the skills with the same name, from 1. */
export type SkillChoice = { kind: "full" } | { kind: "skill"; name: string; nth: number };

/** null when PoB has no number for the skill. 0 when the skill cannot be used now. */
export type Dps = { value: number | null; kind: "skill" | "minion" | "full" };
export type SkillDps = { name: string; nth: number; dps: Dps };

export type Resist = "Fire" | "Cold" | "Lightning" | "Chaos";
export type Attribute = "Str" | "Dex" | "Int";

export type GearItem = { slot: string; name: string; rarity: string; runes: string[]; unread: string[] };

export type BuildInfo = {
  className: string;
  ascendClassName: string;
  level: number;
  /** The act that the resistances are for, 7 for the end of the game, and PoB's guess from the number of passives. */
  act: number;
  actGuess: number;
  /** The skill that the numbers are for. With Full DPS that is only the one selected in PoB. */
  mainSkill: string | null;
  /** What the build file says. Full DPS when the player ticked two or more skills in PoB. */
  fileSkill: SkillChoice | null;
  /** false: the requested skill is not in the build, so the numbers are for the skill of the file. */
  skillFound: boolean;
  skills: { name: string; nth: number; inFullDps: boolean }[];
  dps: Dps;
  /** About what the skill panel in the game says, which leaves out the armour and resistances of the enemy. null when that
   * is not known: attacks that can miss, minions, and several skills together. */
  panelDps: number | null;
  stats: Stats;
  resistCaps: Record<Resist, number>;
  attributes: Record<Attribute, number>;
  gear: GearItem[];
  /** Where gear can go: of the weapon slots only those that the main skill uses, and not when they are empty. */
  slots: string[];
  /** Whether the boots have movement speed, which does not count in the value of an item. */
  hasMovementSpeed: boolean;
  passivePoints: number;
  /** The points that the passives cost: one that is taken for both weapon sets costs one, and some items give points. */
  spentPoints: number;
  /** The passives that took a point, by their number in the tree. */
  passives: number[];
  /** The support gems of the main skill. */
  gems: string[];
  /** Of the character that was imported from the player's account, or null. */
  league: string | null;
  realm: string | null;
  /** Against whom the numbers are, and whom the build file has. */
  enemy: Enemy;
  fileEnemy: Enemy;
  /** Saved numbers that the engine calculates differently, for the skill of the file. */
  mismatches: { stat: string; saved: number; current: number }[];
};

/** kind: PoB's name; "None" is a normal monster. resist: against fire, cold and lightning, in percent. */
export type Enemy = { kind: "None" | "Boss" | "Pinnacle" | "Uber"; level: number; resist: number };

/** Like in PoB, or a normal monster or a boss of the level of the character. */
export const ENEMY_CHOICES = ["pob", "monster", "boss"] as const;
export type EnemyChoice = (typeof ENEMY_CHOICES)[number];

/** A requirement that is not met. `item` is what needs it: the new item, other gear or a gem. */
export type Unmet = { what: "level" | Attribute; needs: number; has: number; item: string };

/** The build now and with the item in one slot. */
export type SlotResult = {
  slot: string;
  replaces: string | null;
  /** Other gear that comes off, for example the shield next to a two-handed weapon. */
  alsoRemoves: string[];
  before: Stats;
  after: Stats;
  dps: { before: Dps; after: Dps };
  resistCaps: { before: Record<Resist, number>; after: Record<Resist, number> };
  /** Stat lines of the replaced item that PoB does not fully understand. */
  unreadOld: string[];
  /** Everything the new item needs and the character lacks, and other gear that lacks something because of it. */
  unmet: Unmet[];
  /** The most that the character has. It is not in the score. */
  mana: { before: number; after: number };
  /** PoB's reason why the main skill cannot be used with the item. */
  skillBlocked: string | null;
  /** The weapon set that the main skill uses. */
  weaponSet: { before: number; after: number };
  /** With matchWorn: what the new item got to be on a par with the replaced one. null when nothing. */
  added: { quality: number | null; runes: string[] } | null;
};

export type CompareResult = {
  itemName: string;
  /** PoB's type of the base, for example "Ring". */
  itemType: string;
  rarity: string;
  quality: number;
  /** One entry for every slot the item fits. None for flasks and charms, and for a jewel without a socket. */
  slots: SlotResult[];
  /** Jewel sockets that turned out worse in a quick calculation, so that they are not in `slots`. */
  skippedSockets: number;
  /** What a life or mana flask does, next to the one in use. */
  flask: FlaskResult | null;
  charm: CharmResult | null;
  /** The stat lines that PoB does not fully understand. PoB leaves these out of the numbers. */
  unread: string[];
};

/** uses: how often it can be used when it is full. others: the lines that are not in these numbers. */
export type FlaskNumbers = { name: string; amount: number; /** What comes back in the first second. */ fast: number; uses: number; others: string[] };
/** level: what the item needs. */
export type FlaskResult = { kind: "Life" | "Mana"; level: number; now: FlaskNumbers | null; then: FlaskNumbers };
export type CharmNumbers = { name: string; base: string; buff: string[]; duration: number; uses: number; others: string[] };
/** limit: how many charms the belt lets the character use. */
export type CharmResult = { level: number; limit: number; worn: CharmNumbers[]; then: CharmNumbers };

/** What the player cares about: balanced, tougher, or more damage. */
export type Focus = "seimbang" | "tahan" | "sakit";

export type Verdict = "PAKAI" | "SIMPAN" | "TERGANTUNG" | "LEWATI";

/** The judgement for one slot. The numbers are changes in percent with one decimal. */
export type SlotVerdict = {
  slot: string;
  replaces: string | null;
  verdict: Verdict;
  /** With SIMPAN: the level from which the item can be used. */
  keepUntilLevel: number | null;
  score: number;
  durability: number;
  /** null when DPS does not count, because PoB has no number for the skill. */
  dpsChange: number | null;
  /** For the player, at most three, the most important first. */
  reasons: string[];
  /** The largest changes in a few words, at most three, for the shelf. */
  changes: string[];
  /** In sentences: which line the change comes from, and what else goes that is not in the score. */
  remarks: string[];
  /** What the player should know besides the reasons, such as lines that are not in the numbers. */
  notes: string[];
  /** true: there was nothing alike to compare it with, so the score says nothing. */
  hasNoScore?: boolean;
  /** true: a flask or charm. The score is about what it does itself, and not about the character. */
  isOwnScale?: boolean;
  /** true: LEWATI only because of the score, so quality and runes could still save the item. */
  lostOnScore: boolean;
};

/** The character with one line less on an item. hits: the biggest one of each type that it survives, in the order of CARD_HITS. */
export type WithoutLine = { text: string; dps: number | null; hits: number[] };
/** For one slot. old: of the character as it is. now: of the character with the new item. */
export type Explained = { old: WithoutLine[]; now: WithoutLine[] };

export type ItemVerdict = {
  itemName: string;
  rarity: string;
  /** The best slot first. */
  slots: SlotVerdict[];
  /** Why there is no slot for the item, when `slots` is empty. */
  noSlot: string | null;
};

// ---- Crafting ------------------------------------------------------------------

export type Side = "Prefix" | "Suffix";
export type Rarity = "NORMAL" | "MAGIC" | "RARE" | "UNIQUE" | "RELIC";

/** An item that can be changed, in one slot. */
export type CraftTarget = {
  /** "worn:Boots", or "shelf:<id>:Ring 1" for every slot that an item on the shelf fits. */
  id: string;
  slot: string;
  itemName: string;
  rarity: Rarity;
  /** Corrupted, mirrored or sanctified: nothing can change it any more. */
  isLocked: boolean;
  /** The runes in its sockets, or null for an empty one. */
  sockets: (string | null)[];
  /**
   * Free places for random modifiers. For a normal or magic item those it has once it is rare.
   * null: the text of the item does not say which of its lines are prefixes and suffixes.
   */
  open: Record<Side, number> | null;
  /** Its modifiers, when `open` is known. isFixed: fractured. */
  mods: { text: string; side: Side; group: string; isFixed: boolean }[];
  /** Whether PoB knows between which values its modifiers can be. */
  hasRanges: boolean;
  /** Its stat lines that PoB does not fully understand, so that they are not in the numbers. */
  unread: string[];
};

/** A kind of modifier that could still appear on an item: its lowest and its highest value. */
export type PoolEntry = {
  group: string;
  side: Side;
  low: { modId: string; text: string };
  high: { modId: string; text: string };
};

/** What an essence puts on an item. `low` and `high` are the texts with the lowest and highest value. */
export type EssenceMod = { modId: string; group: string; side: Side; low: string; high: string };

/** What happens to an item, in the order of these fields. */
export type Change = {
  /** "None" empties the socket. */
  rune?: { socket: number; name: string };
  /** The item becomes rare and keeps its modifiers. */
  toRare?: boolean;
  /** Positions in `mods`. */
  remove?: number[];
  /** roll 0 is the lowest value of the modifier, 1 the highest. */
  add?: { modId: string; roll: 0 | 1 }[];
  /** All values of the item at their lowest or highest. */
  reroll?: 0 | 1;
};

export type Trial = { target: string; change: Change };
export type TrialNumbers = Pick<SlotResult, "before" | "after" | "dps" | "resistCaps" | "unmet" | "skillBlocked"> & {
  /** Of the item that was tried, as it is: its quality is not raised. */
  weapon: WeaponDps | null;
};
export type WeaponDps = { physical: number; elemental: number };
export type TrialResult = TrialNumbers | { error: string };

/** An item without any modifiers that the character could find for a slot. Also a target for trials. */
export type BaseTarget = { id: string; slot: string; base: string };

/** What to look for while playing, in the slot that is easiest to improve. */
export type GrindHint = {
  slot: string;
  /** null for an empty slot. */
  worn: string | null;
  base: string;
  /** The value of the base without modifiers, and with the first of `stats`. */
  score: number;
  scoreWithStat: number;
  /** Kinds of modifiers, the best first, at most three. */
  stats: string[];
  /** What `worn` has that does not count in the value, for example movement speed. null: that is not known. */
  uncounted: string[] | null;
};

/** One step that the player can take with what they have. All texts are for the player. */
export type Suggestion = {
  id: string;
  /** "worn:Boots" or "shelf:<id>": the slot does not matter for an item on the shelf. */
  itemId: string;
  /** certain: the player knows what they get. risky: something of the item can be lost. */
  kind: "certain" | "random" | "risky";
  /** The name of what is used, how many of it, and how many the player has. */
  resource: string;
  uses: number;
  owned: number;
  itemName: string;
  rarity: Rarity;
  /** "Pakai Exalted Orb ke {item} (Weapon 1)": what stands before and after the name of the item. */
  title: [before: string, after: string];
  subtitle: string;
  /** The value afterwards, in percent, compared with the gear in use. */
  score: { low: number; high: number };
  facts: { now: string; result: string; cost: string; risk: string; stop: string };
  /** What could happen, the best first. Empty when the player knows beforehand. */
  outcomes: Outcome[];
};

export type Outcome = {
  text: string;
  low: number;
  high: number;
  /** false: the numbers of PoB stay the same, so the value says nothing about this modifier. */
  isCounted: boolean;
  /** Why the item could not be used then, or null. */
  blocked: string | null;
};

// ---- Looking things up ----------------------------------------------------------

/** One item that the character wears, with everything that is on it. */
export type GearDetail = {
  slot: string;
  /** false for the weapon set that the main skill does not use: that one is not in the numbers. */
  isUsed: boolean;
  name: string;
  base: string;
  /** PoB's type of the base, for example "Quarterstaff". */
  type: string;
  rarity: Rarity;
  quality: number;
  itemLevel: number | null;
  isLocked: boolean;
  sockets: (string | null)[];
  /** bonded: only works for a character that something gives the use of it. isRead: whether PoB
   * understands the line, so that it can be in the numbers. */
  lines: { text: string; kind: "implicit" | "explicit" | "rune" | "bonded" | "enchant"; isRead: boolean }[];
};

export const DATA_KINDS = ["stat", "base", "unique", "rune", "essence", "gem"] as const;
export type DataKind = (typeof DATA_KINDS)[number];

/** itemType: PoB's name for a type of items, for example "Boots". Only for stats and bases. */
export type DataQuery = { text: string; kind?: DataKind; itemType?: string };

export type DataEntry = {
  kind: DataKind;
  name: string;
  /** "Prefix" or "Suffix" for a stat, the type for a base, the base for a unique, the tags for a gem. */
  detail: string;
  /** From this item level a stat can appear. For the others: what the character needs. */
  level: number | null;
  lines: string[];
  /** For a stat: the types of items on which it can appear by chance, according to PoB. */
  itemTypes: string[];
  /** Whether an item only has some of the lines. */
  isChoice: boolean;
};

/** At most 20 entries, the best matches first. */
export type DataAnswer = { total: number; perKind: Partial<Record<DataKind, number>>; entries: DataEntry[] };

// ---- Buying --------------------------------------------------------------------

export type Element = "Fire" | "Cold" | "Lightning";

/** A stat that an item for the slot can have, as the trade site knows it. */
export type TradeStat = {
  modId: string;
  /** For example "explicit.stat_3299347043". */
  tradeId: string;
  side: Side;
  /** The highest value that this character can come across, and the number in it: of "Adds 5 to 9" the
   * average, like on the trade site. */
  text: string;
  amount: number;
  /** The modifier for the same stat that gives about half of that, when there is one. */
  half: { modId: string; roll: 0 | 1; amount: number } | null;
};

export type TradeSlot = {
  slot: string;
  /** The item in use. */
  worn: CraftTarget | null;
  /** The category on the trade site, for example "accessory.ring". */
  category: string;
  /** Whether such items can need attributes. The site finds no rings at all with a limit for those. */
  hasNeeds: boolean;
  /** The attributes of the character without the worn item. */
  limits: Record<Attribute, number>;
  /** Targets for trials: items without modifiers that the character could wear here. */
  bases: BaseTarget[];
  stats: TradeStat[];
  /** Of the weapon in use, when the main skill attacks with it. */
  weapon: WeaponDps | null;
  /** What the trade site calls the total of an attribute or a resistance on an item, for those that an
   * item for this slot can have. */
  totals: Partial<Record<Attribute | Element, string>>;
  movementSpeed: string | null;
};

export const TRADE_TARGETS = [3, 5, 10] as const;
/** What the trade site calls them. */
export const TRADE_CURRENCIES = { exalted: "Exalted", divine: "Divine", chaos: "Chaos" } as const;
export type TradeCurrency = keyof typeof TRADE_CURRENCIES;

/** What the player chooses on the screen "Beli". */
export type TradeChoices = {
  slot: string;
  /** How much better the item has to be, in percent of value. */
  target: (typeof TRADE_TARGETS)[number];
  /** Whether it must have movement speed. */
  needsSpeed: boolean;
};

/** The most that the player wants to spend. */
export type TradeBudget = { currency: TradeCurrency; amount: number };

/** What to search for. All texts are for the player. */
export type TradePlan = {
  slot: string;
  worn: string | null;
  /** The stats that count, with about how much they add to the value, the best first. */
  wanted: { text: string; gain: number }[];
  /** Instead of `wanted`, for a weapon to attack with: which DPS counts, how much of it the site has to
   * show, and how much the one in use has. The site counts with 20% quality, and `now` is as it is. */
  weapon: { kind: "physical" | "elemental" | "total"; least: number; now: number } | null;
  level: number;
  required: string[];
  warnings: string[];
};

/** There is nothing to search for, and why. */
export type NoTradePlan = { slot: string; worn: string | null; reason: string };

export type TradeAnswer =
  /** cannotOpen: why the search cannot be opened although there is a plan, or null. */
  | { ok: true; plan: TradePlan | NoTradePlan; league: string; cannotOpen: string | null }
  | { ok: false; message: string };

/** What the player can choose from on the screen "Beli". */
export type TradeView = {
  slots: { slot: string; worn: string | null; rarity: string }[];
  /** The slot that is easiest to improve, or null while that is being worked out. */
  suggestedSlot: string | null;
  /** Whether the boots have movement speed now, so that new ones should have it too. */
  hasMovementSpeed: boolean;
  /** What the player has, with how much of it one purchase may take. */
  budgets: (TradeBudget & { owned: number })[];
  share: CraftChoices["share"];
};

// ---- Levelling up --------------------------------------------------------------

/** A passive close to those that the character has. */
export type Passive = {
  id: number;
  name: string;
  kind: "Notable" | "Normal";
  /** How many points it takes from here. */
  points: number;
  /** The names of all passives on the way, this one last. */
  path: string[];
  /** Whether some on the way let the player choose an attribute. Those are not in the numbers. */
  hasAttributes: boolean;
  stats: string[];
  /** Those of `stats` that PoB does not fully understand. */
  uncounted: string[];
};

export type Support = {
  id: string;
  name: string;
  /** I to V in the game: the level of the Uncut Support Gem that it takes. */
  tier: number;
  /** The same for "Crescendo I" and "Crescendo II". */
  family: string;
  text: string;
};

/** Passives that the character has and can give back together. */
export type Refund = { id: number; nodes: { id: number; name: string; stats: string[] }[] };

export type LevelUp = {
  passives: Passive[];
  refunds: Refund[];
  /** The main skill, or null when the build has none. */
  skill: {
    name: string;
    /** The highest tier of support gem on any skill. */
    tier: number;
    gems: { index: number; name: string; tier: number; family: string }[];
    supports: Support[];
    gem: SkillGem | null;
  } | null;
};

/** The gem of the main skill. A skill that comes from an item or the weapon has none. */
export type SkillGem = {
  name: string;
  /** Made from an Uncut Spirit Gem instead of an Uncut Skill Gem. */
  isSpirit: boolean;
  level: number;
  /** The higher levels that the character can use. */
  levels: number[];
  /** The first one that it cannot use yet. needs: the level of the character. */
  next: { level: number; needs: number } | null;
};

/** With a passive and those on the way to it, with exactly these `nodes` and without exactly those in `without`, without one and those
 * behind it, with other support gems for the main skill, or with the gem of the main skill at a higher level. */
export type LevelUpTrial = { passive?: number; nodes?: number[]; without?: number[]; refund?: number; remove?: number; add?: string; gemLevel?: number };
export const SUPPORT_TIERS = [1, 2, 3, 4, 5] as const;

/** What one step is worth, in percent like for an item. */
export type Worth = { score: number; durability: number; dpsChange: number | null };

export type PassiveAdvice = Passive & Worth & { perPoint: number };

export type SupportAdvice = Omit<Support, "family"> & Worth & {
  /** The support gem that it takes the place of, or null when it needs an empty socket. */
  replaces: string | null;
  /** The place of that gem in its group. */
  remove: number | null;
  mana: { before: number; after: number } | null;
};

export type GemLevelAdvice = Worth & {
  /** Also the level of the uncut gem that it takes. */
  level: number;
  mana: { before: number; after: number } | null;
  /** The attributes that it lacks for this level. */
  unmet: Unmet[];
};

export type LevelUpPlan = {
  /** The best per point first. */
  passives: PassiveAdvice[];
  /** The best for a single point, also when it is not a notable. */
  onePoint: PassiveAdvice | null;
  /** What the character has now and hardly adds anything, with how much goes away without it. */
  refunds: { id: number; names: string[]; stats: string[]; lost: number }[];
  /** How many passives were tried. */
  tried: number;
  support: {
    skill: string;
    /** Up to which tier was looked. */
    tier: number;
    /** What the skill has now, with what each is worth. null: PoB could not tell. */
    gems: { name: string; worth: number | null }[];
    swaps: SupportAdvice[];
    additions: SupportAdvice[];
  } | null;
  /** The gem of the main skill at a higher level, the best first. usable: how many higher levels it could have. */
  gem: Omit<SkillGem, "levels"> & { levels: GemLevelAdvice[]; usable: number } | null;
};

export type LevelUpAnswer = { ok: true; plan: LevelUpPlan } | { ok: false; message: string };

/** mana: what the main skill costs, or null. ehp: PoB's effective hit pool, which also knows evasion and block. */
export type LevelUpNumbers = Omit<TrialNumbers, "weapon"> & { mana: { before: number; after: number } | null; ehp: { before: number; after: number } };

// ---- The passive tree ------------------------------------------------------------

export type TreeNode = {
  id: number;
  /** In PoB's measure: the tree is about 25,000 wide, and what a passive is drawn with about 60. */
  x: number;
  y: number;
  kind: "Normal" | "Notable" | "Keystone" | "Socket" | "ClassStart" | "AscendClassStart";
  name: string;
  stats: string[];
  /** Those of `stats` that PoB does not fully understand. */
  uncounted?: string[];
  /** The ascendancy that it belongs to. */
  ascendancy?: string;
  /** What it is connected to, each connection only at one of its ends. */
  links: number[];
  /** The player chooses an attribute for it. */
  isAttribute?: boolean;
  /** Cannot be taken by this character now. */
  isClosed?: boolean;
};

/** cx, cy, r: the circle that a curved one follows. */
export type TreeLine = { a: number; b: number; cx?: number; cy?: number; r?: number };

export type PassiveTree = {
  className: string;
  /** "None" before the player has one. */
  ascendancy: string;
  start: number;
  ascendancyStart: number | null;
  nodes: TreeNode[];
  lines: TreeLine[];
  /** set: the weapon set that it is for, or 0. */
  taken: { id: number; set: number }[];
};

// ---- A plan for the next points ----------------------------------------------------

/** Damage first, both, or survival first. */
export const DIRECTIONS = ["sakit", "dua", "tahan"] as const;
export type Direction = (typeof DIRECTIONS)[number];
export const PLAN_POINTS = [10, 20, 40] as const;

/** How much more, as a logarithm, so that several can be added up. */
export type Gain = { damage: number; survival: number };
/** dps: null when PoB has no number for the main skill. ehp: PoB's effective hit pool. */
export type PlanNumbers = { dps: number | null; ehp: number };

/** What the passives around the character do. start: the character as it is, or null when nothing could be tried. */
export type Around = {
  start: { dps: Dps; stats: Stats; ehp: number } | null;
  gains: Map<number, Gain>;
  /** The notables that change something, in percent. toughness: of the effective hit pool. */
  worth: PassiveWorth[];
};
export type PassiveWorth = { id: number; points: number; dps: number | null; toughness: number };

export type RouteStep = PlanNumbers & {
  /** The passive that it is about, and all that have to be taken for it, in that order. */
  id: number;
  name: string;
  kind: "Normal" | "Notable";
  nodes: number[];
  stats: string[];
  /** What this step adds, like for an item. The numbers of the step are of the character after it. */
  score: number;
};
export type Route = { direction: Direction; steps: RouteStep[]; end: PlanNumbers };

/** The route that the player chose. */
export type BuildPlan = {
  direction: Direction;
  /** For how many points it was made. */
  points: number;
  /** What the character had then. */
  had: number[];
  start: PlanNumbers;
  steps: RouteStep[];
  /** Everything else that the numbers depend on, to notice when that changes. */
  basis: string;
};

/** The plan as the screens show it. taken: how many of its points the character has. steps: `nodes` is what is still to come. */
export type PlanView = Omit<BuildPlan, "had" | "basis" | "steps"> & {
  steps: (RouteStep & { isDone: boolean })[];
  taken: number;
  end: PlanNumbers;
  /** The rest is being worked out again, because something else has changed. */
  isUpdating: boolean;
};

/** The same number of points in other places. drop, take: in an order that works in the game, first all that are given back and then the
 * new ones. The numbers are of the character after it. */
export type Rearrangement = { drop: number[]; take: number[]; end: PlanNumbers };
/** How far the search for a better place for the points is. */
export type TreeSearch = {
  isDone: boolean;
  /** From 0 to 1. */
  part: number;
  /** How many trees PoB has calculated. */
  tried: number;
  /** The character as it is, or null before that is known. */
  start: PlanNumbers | null;
  /** What the character does not have in the trees that were tried just now. */
  trying: number[];
  /** The fewest points first. Empty until the search is done, and also when nothing better was found. */
  options: Rearrangement[];
};
export type RearrangeAnswer = { ok: true; search: TreeSearch } | { ok: false; message: string };

/** One passive that the player looks at. nodes: what has to be taken for it, or what goes with it; empty when it cannot be taken now.
 * dps, toughness: in percent, or null when that is not known. */
export type TreePassive = { id: number; isTaken: boolean; nodes: number[]; hasAttributes: boolean; dps: number | null; toughness: number | null };

export type TreeAnswer = { ok: true; tree: PassiveTree } | { ok: false; message: string };
/** routes: null when only what is close was asked for. */
export type ExploreAnswer = { ok: true; worth: PassiveWorth[]; start: PlanNumbers | null; routes: Route[] | null } | { ok: false; message: string };
export type PassiveAnswer = { ok: true; passive: TreePassive } | { ok: false; message: string };

// ---- Changes that the player made ----------------------------------------------

/** A passive that the player looked for by name. points: how many it takes, or gives back when the character has it. */
export type FoundPassive = Omit<Passive, "kind"> & { kind: string; isTaken: boolean; isAscendancy: boolean };

export type FindAnswer = { ok: true; passives: FoundPassive[]; more: number } | { ok: false; message: string };

/** hits: how many of a boss of that level the character survives, on average. level: of the boss. now: at the level of the
 * character. end: in the last area of the act. next: in the first area of the next act. */
export type OutlookStage = { id: "now" | "end" | "next"; act: number; level: number; hits: number; resists: Record<Resist, number> };
/** act, next: 7 is the end of the game. */
export type Outlook = { act: number; next: number; stages: OutlookStage[] };
/** outlook: null after the last act. */
export type OutlookAnswer = { ok: true; outlook: Outlook | null } | { ok: false; message: string };
/** Where new gear adds the most to what the character survives, the best first. */
export type ToughSlotsAnswer = { ok: true; slots: GrindHint[] } | { ok: false; message: string };

/** One thing that the player did in the game. place: a slot like the app names it, also "Jewel Socket 1", "Life Flask" and
 * "Charm". attribute: what the passives on the way become that let the player choose. */
export type BuildChange = {
  level?: number;
  /** 1 to 6, or 7 for the end of the game: what is taken off the resistances. */
  act?: number;
  take?: number; attribute?: Attribute;
  /** A way through the tree, one after the other. `attribute` is for those that let the player choose. */
  takeAll?: number[];
  /** From 1: which form a reward of a quest has, when there are more. */
  option?: number;
  refund?: number;
  /** One after the other. Refused when another passive would go with one of them. */
  refundAll?: number[];
  wear?: string; place?: string;
  takeOff?: string;
  /** For the main skill, or for the skill at `group`. */
  addSupport?: string; removeSupport?: number;
  gemLevel?: number;
  group?: number;
  /** gemLevel then is the level of the new gem. */
  addSkill?: string;
  removeSkill?: number;
  /** "None" for none. */
  ascendancy?: string;
};

/** What a new character can be. actLevels: from which level on a character usually is in an act. */
export type StartOptions = { classes: { name: string; ascendancies: string[] }[]; actLevels: number[] };

/** What the player can change by hand. */
export type BuildParts = {
  ascendancy: string;
  ascendancies: string[];
  /** label: the slot as the app names it. */
  slots: { slot: string; label: string; name: string | null; rarity: string | null }[];
  /** maxLevel: null for a skill of an item or the weapon, which has no gem. */
  skills: { group: number; name: string; level: number; maxLevel: number | null; isMain: boolean; supports: { index: number; name: string }[] }[];
  /** options: when the player chose between more rewards. option: from 1, the one that the character has. */
  quests: { id: number; name: string; stats: string[]; isTaken: boolean; options: { name: string; stats: string[] }[]; option: number | null }[];
  /** The notables, keystones and jewel sockets. points: how many go with it when it is given back. */
  taken: { id: number; name: string; points: number; isAscendancy: boolean }[];
};

/** A build that is looked at without opening it. */
export type Inspected = {
  info: BuildInfo;
  parts: BuildParts;
  /** Everything that is worn or carried in a slot. lines: what tells it apart from another item with the same name. level: that it needs. */
  items: { slot: string; label: string; name: string; lines: string[]; level: number }[];
  /** isBig: a notable, a keystone or a jewel socket. set: the weapon set that it is for, or 0. */
  passives: { id: number; name: string; isBig: boolean; set: number }[];
  /** What the player set in PoB's Config tab. */
  config: string[];
  /** How many passive trees the build has, and the name of the one that is used. */
  versions: number;
  version: string | null;
};

// ---- The character at later levels ------------------------------------------------

/** With the gear of now. dps: against a normal monster of that level, or null when PoB has no number. life: of such a monster. hits: of a
 * normal boss that the character survives. gemLevel: of the main skill, or null when it has no gem. unmet: attributes that are lacking. */
export type FutureStop = { level: number; act: number; dps: number | null; life: number; hits: number; gemLevel: number | null; unmet: Unmet[] };
/** nodes: the passives that are taken on the way, one for each level, in that order. gem: the main skill. The first stop is now. */
export type Forecast = { direction: Direction; nodes: number[]; stops: FutureStop[]; gem: string | null };
export type ForecastAnswer = { ok: true; done: number; total: number; result: Forecast | null } | { ok: false; message: string };

// ---- The card of the character ------------------------------------------------------

/** The order of the hits in EmptySlot. */
export const CARD_HITS = ["Physical", "Fire", "Cold", "Lightning", "Chaos"] as const;
/** The character without what it wears in this slot. dps: 0 when the skill cannot be used then, null when it went with the item or PoB
 * has no number. hits: the biggest one of each type that it survives. */
export type EmptySlot = { slot: string; dps: number | null; hits: number[] };
/** What a piece of gear does, against an empty slot. source: the skill does not work without it. */
export type Gift = { kind: "source" } | { kind: "dps" | "hit"; percent: number };
/** base: null when the name says it already. lines: the ones that matter the most first, shortened. */
export type CardGear = { slot: string; name: string; base: string | null; rarity: Rarity; icon: string; lines: string[]; gift: Gift | null };
/** Everything that is written on the card, apart from the name of the character and the passive tree. */
export type Card = {
  who: string; level: number;
  /** gemLevel: null for a skill without a gem. */
  skill: string | null; gemLevel: number | null; supports: string[];
  dps: number | null; enemy: string;
  life: number; energyShield: number; physicalHit: number;
  resists: { type: Resist; value: number; cap: number; hit: number }[];
  points: number;
  gear: CardGear[];
};
/** done, total: how far it is. The screen asks again until all is known: before that some gear has no gift yet. */
export type CardAnswer = { ok: true; done: number; total: number; card: Card } | { ok: false; message: string };

// ---- What makes another build stronger -------------------------------------------

/** What can be taken over from another build by itself. tree: with the jewels in it and the ascendancy. config: what is assumed in PoB's Config tab. */
export const PARTS = ["weapon", "gems", "tree", "body", "helmet", "gloves", "boots", "amulet", "rings", "belt", "flasks", "other", "config", "level"] as const;
export type Part = (typeof PARTS)[number];
/** The character with some parts of another build. dps: null when the skill is not there or PoB has no number for it. */
export type Blend = { dps: number | null; ehp: number };

/** A part that differs. id: "skill" for weapon and gems together, because one does not work without the other.
 * mine, theirs: what there is in it. level: the highest that its items need, or 0. */
export type DissectPart = { id: Part | "skill"; parts: Part[]; mine: string[]; theirs: string[]; level: number };
/** times: how many times as much it makes; under 1 the character has the better one. share: of what all parts do together, up or down, in
 * percent, or null when that is as good as nothing. alone: what the character would have with only this part, or null when that is not known. */
export type PartWorth = { times: number; share: number | null; alone: number | null };
export type DissectedPart = DissectPart & { dps: PartWorth | null; ehp: PartWorth | null };
/** rest: what the parts together do more or less than each by itself, as percent of the same whole. */
export type Dissection = {
  mine: PlanNumbers; theirs: PlanNumbers; skill: { mine: string | null; theirs: string | null }; myLevel: number;
  parts: DissectedPart[]; rest: { dps: number | null; ehp: number | null };
};
/** done, total: builds that PoB has to calculate for it. */
export type DissectAnswer = { ok: true; done: number; total: number; result: Dissection | null } | { ok: false; message: string };

export type PlayersAnswer = { ok: true; players: LogPlayer[] } | { ok: false; message: string };
export type PartsAnswer = { ok: true; parts: BuildParts } | { ok: false; message: string };
export type StartAnswer = { ok: true; options: StartOptions } | { ok: false; message: string };
export type NewCharacter = { name: string; className: string; level: number; act: number };

/** level: the highest that the character can use. */
export type FoundGem = { id: string; name: string; text: string; level: number; maxLevel: number };
export type GemsAnswer = { ok: true; gems: FoundGem[]; more: number } | { ok: false; message: string };

/** What the player reads before another build is taken over. id: to take over exactly what was read. */
export type ImportPreview = {
  id: string;
  /** For example "kode", "link pobb.in" or "berkas monk.xml". */
  from: string;
  /** For example "Invoker level 40". */
  title: string;
  /** now: null when there is no character yet. */
  numbers: { name: string; now: number | null; then: number | null }[];
  /** The skill that the DPS is for, in the new build. */
  skill: string | null;
  /** What would change for the character that is open, or null when there is none. */
  changes: string[] | null;
  isSameClass: boolean;
  /** How many passive trees the build has, and the name of the only one that is read. */
  versions: number;
  version: string | null;
};
export type ImportAnswer = { ok: true; preview: ImportPreview } | { ok: false; message: string };

/** A code for PoB, a build file of PoB, and for the build planner in the game a file with the character, or with the plan. */
/** Defences that go together on a piece of armour that the character can wear. least: from a base that is not too old. better: what
 * the base in use has of that stat, or null when that is of another kind. */
export type FilterKind = { armour: boolean; evasion: boolean; energyShield: boolean; least: { stat: "BaseArmour" | "BaseEvasion" | "BaseEnergyShield"; value: number }; better: number | null };
/** For the item filter of the game. className: as the game calls it. better: names of weapon bases above the one in use. */
export type FilterGear = {
  level: number;
  /** hasDefences: false for rings and the like. With defences and without kinds the character can wear none of it. */
  gear: { className: string; slots: string[]; hasDefences: boolean; kinds: FilterKind[]; better: string[] }[];
  /** The classes that the character does not use. */
  others: string[];
  flasks: { className: string; better: string[] }[];
};

export const EXPORT_KINDS = ["code", "pob", "game", "plan", "filter"] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];
export type ExportAnswer = { ok: true; text: string; fileName: string } | { ok: false; message: string };

/** path: null when the player closed the window without choosing. */
export type SaveAnswer = { ok: true; path: string | null } | { ok: false; message: string };

// ---- What the app keeps -------------------------------------------------------

export type Character = {
  id: string;
  name: string;
  /** A build file of PoB, or a code that the player pasted then. */
  source: { kind: "file"; path: string } | { kind: "code"; savedAt: number };
  /** The skill that the player confirmed. null: not yet. */
  skill: SkillChoice | null;
  /** The choice in the build file at that moment, to notice when the player changes it in PoB. */
  fileSkill: SkillChoice | null;
  focus: Focus;
  league: string;
  /** Since stage 5. Without it the player has not chosen, and it is as in PoB. */
  enemy?: EnemyChoice;
  /** When the player last changed the character in this app. Without it the character is as PoB saved it. */
  editedAt?: number;
  /** Since stage 9. */
  plan?: BuildPlan;
  /** Since stage 11. The name of the character in the log of the game, and up to when that log is written down here. */
  logbook?: { who: string; readTo: number };
};

/** The character before a change, to go back to. */
export type UndoStep = {
  /** The change, as the player reads it. */
  what: string;
  xml: string;
  savedAt: number;
  editedAt?: number;
  /** The main skill before, when the change also changed that. */
  skill?: SkillChoice | null;
  /** The item that the change took from the shelf. */
  shelfItem?: ShelfItem;
};

export type ShelfItem = { id: string; characterId: string; text: string; addedAt: number };

export const CURRENCIES = ["Exalted", "Divine", "Chaos", "Regal", "Alchemy", "Vaal", "Annulment"] as const;

export type Resources = {
  currency: Partial<Record<(typeof CURRENCIES)[number], number>>;
  /** Essences and runes. */
  items: { name: string; count: number }[];
};

export type State = {
  schema: 1;
  /** The PoB folder that the player chose, when the app could not find it. */
  pobDir: string | null;
  activeId: string | null;
  characters: Character[];
  shelf: ShelfItem[];
  /** By league. */
  resources: Record<string, Resources>;
  /** Since stage 2, so older data does not have it. */
  craft?: CraftChoices;
  /** Since stage 3. Whether the Claude app may read what is here. */
  claude?: { isAllowed: boolean };
  /** Since stage 11. The log of the game that the player pointed at, when the app could not find it. */
  gameLog?: string;
};

/** What the player chose for the suggestions. */
export type CraftChoices = {
  /** How many percent of a currency one step may take. */
  share: 10 | 25 | 50 | 100;
  /** Whether steps that can ruin gear in use are shown. */
  allowRiskyWorn: boolean;
  /** The patch that the player plays, or null for the one that the rules were checked for. */
  gamePatch: string | null;
};

/** One saved version of a character. */
export type Snapshot = {
  /** When PoB saved the build, in milliseconds. */
  savedAt: number;
  level: number;
  skill: string | null;
  dps: Dps;
  stats: Stats;
  /** runes, passivePoints, gems and enemy: since stage 5. Before that the enemy was as in PoB. */
  gear: { slot: string; name: string; runes?: string[] }[];
  passivePoints?: number;
  /** The support gems of the main skill. */
  gems?: string[];
  enemy?: EnemyChoice;
};

// ---- What is on this computer --------------------------------------------------

export type PobStatus =
  /** never-opened: installed, but PoB still has to finish that by itself. not-poe2: PoB for the first game. */
  | { kind: "missing" | "never-opened" | "incomplete" | "not-poe2" }
  /** isBundled: the one that came with the app. */
  | { kind: "ok"; dir: string; version: string; isBundled: boolean };

/** A build that the player saved in PoB. `name` includes the folders below the folder for builds. */
export type BuildFile = { path: string; name: string; className: string; level: number; savedAt: number };

// ---- What the screens get ------------------------------------------------------

/** The first thing that the player still has to do before the app can judge items. */
export type SetupStep = "pob" | "build" | "character" | "skill" | "done";

/**
 * Why the player has to look at the main skill:
 * first: it was never confirmed; missing: the confirmed skill is no longer in the build;
 * changed-in-pob: the file now has another main skill than when the player confirmed this one.
 */
export type SkillQuestion = "first" | "missing" | "changed-in-pob";

export type CharacterView = {
  id: string;
  name: string;
  savedAt: number;
  info: BuildInfo;
  /** What the player confirmed, or null. */
  skill: SkillChoice | null;
  /** The skill that the DPS is for, as the player reads it, or null when the build has no skill. */
  skillLabel: string | null;
  weakestHit: Resist | "Physical";
  enemy: EnemyChoice;
  /** The enemy in PoB is far above the level of the character, and the player has not chosen yet. */
  isEnemyTooHard: boolean;
  focus: Focus;
  league: string;
  history: Snapshot[];
  skillQuestion: SkillQuestion | null;
  /** The player changed it in this app since PoB saved it. */
  isEdited: boolean;
  /** The last change that can be undone, as the player reads it, or null. */
  undo: string | null;
  plan: PlanView | null;
  /** null: the player writes everything down. */
  logbook: LogbookView | null;
};

/** sparePoints: passive points that the character has and that are not in this app yet. problem: why it does not work now. */
export type LogbookView = { who: string; sparePoints: number; problem: string | null };

export type ShelfView = {
  id: string;
  itemName: string;
  rarity: string;
  /** As the player copied it. */
  text: string;
  /** null while it is calculated, or when that failed. */
  verdict: ItemVerdict | null;
  /** Why there is no verdict. */
  note: string | null;
  canDiscard: boolean;
};

export type ClaudeView = {
  isAllowed: boolean;
  /** The last thing that Claude has read since the app was opened: the title of the tool, and when. */
  lastRead: { tool: string; at: number } | null;
  /** For the player: why it does not work although it is allowed. */
  problem: string | null;
};

/** The names of items of which it is not known where they have room. */
export type Unreadable = { worn: string[]; shelf: string[] };

/** What the player could do with their resources. */
export type CraftView = {
  /** empty: there are no resources yet. busy: what is shown is still being calculated again. */
  status: "empty" | "busy" | "ready";
  /** What the player has some of, by its full name. */
  owned: Record<string, number>;
  suggestions: Suggestion[];
  /** null while it is calculated, or when there is nothing worth looking for. */
  hint: GrindHint | null;
  /** What the player has but should not use, with the reason. */
  notAdvised: string | null;
  unreadable: Unreadable;
  /** Whether the shelf has more items than are looked at. */
  isShelfCut: boolean;
  /** Why nothing could be calculated, or null. */
  problem: string | null;
  /** The last step that the player has done, until the app knows the new item. */
  done: { what: string; next: string } | null;
  rules: { patch: string; checked: string; isOutdated: boolean; sources: { resource: string; text: string; url: string }[] };
  gamePatch: string;
  share: CraftChoices["share"];
  allowRiskyWorn: boolean;
};

export type View = {
  /** false until the app has looked for PoB and the character for the first time. */
  isReady: boolean;
  setup: SetupStep;
  /** The PoB that the app calculates with. */
  pob: PobStatus;
  /** Whether PoB is installed, to import a character with. */
  hasPob: boolean;
  /** For the player, about something that is not as it should be. */
  notices: string[];
  /** What the app is doing now, or null. */
  busy: string | null;
  builds: BuildFile[];
  characters: { id: string; name: string }[];
  /** The name of the character that was open, known before the engine is. */
  activeName: string | null;
  character: CharacterView | null;
  shelf: ShelfView[];
  leagues: string[];
  resources: Resources;
  craft: CraftView;
  trade: TradeView;
  claude: ClaudeView;
  craftNames: { runes: string[]; essences: string[] };
};

export type Answer = { ok: true } | { ok: false; message: string };
export type CheckAnswer = { ok: true; verdict: ItemVerdict; result: CompareResult } | { ok: false; message: string };
