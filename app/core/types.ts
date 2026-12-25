// Types that the engine, the rules and the screens share.

/** Numbers under PoB's own names. What PoB does not calculate is 0, and infinite is 1e308. */
export type Stats = Record<
  | "Life" | "EnergyShield" | "FireResist" | "ColdResist" | "LightningResist" | "ChaosResist"
  | "PhysicalMaximumHitTaken" | "FireMaximumHitTaken" | "ColdMaximumHitTaken"
  | "LightningMaximumHitTaken" | "ChaosMaximumHitTaken" | "CombinedDPS" | "FullDPS",
  number
>;

export type BuildInfo = {
  className: string;
  ascendClassName: string;
  level: number;
  mainSkill: string | null;
  stats: Stats;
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
