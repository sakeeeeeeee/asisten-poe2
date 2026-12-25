// Types that the engine, the rules and the screens share.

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

export type GearItem = { slot: string; name: string; rarity: string; unread: string[] };

export type BuildInfo = {
  className: string;
  ascendClassName: string;
  level: number;
  /** The skill that the numbers are for. With Full DPS that is only the one selected in PoB. */
  mainSkill: string | null;
  /** What the build file says. Full DPS when the player ticked two or more skills in PoB. */
  fileSkill: SkillChoice | null;
  /** false: the requested skill is not in the build, so the numbers are for the skill of the file. */
  skillFound: boolean;
  skills: { name: string; nth: number; inFullDps: boolean }[];
  dps: Dps;
  stats: Stats;
  resistCaps: Record<Resist, number>;
  attributes: Record<Attribute, number>;
  gear: GearItem[];
  /** Saved numbers that the engine calculates differently, for the skill of the file. */
  mismatches: { stat: string; saved: number; current: number }[];
};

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
  /** One entry for every slot the item fits. */
  slots: SlotResult[];
  /** The stat lines that PoB does not fully understand. PoB leaves these out of the numbers. */
  unread: string[];
};
