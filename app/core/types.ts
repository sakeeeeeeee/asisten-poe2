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

export type CompareResult = {
  itemName: string;
  quality: number;
  /** One entry for every slot the item fits, with the build's numbers now and with the item in that slot. */
  slots: { slot: string; replaces: string | null; before: Stats; after: Stats }[];
  /** The stat lines that PoB does not fully understand. PoB leaves these out of the numbers. */
  unread: string[];
};
