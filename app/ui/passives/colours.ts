// The colour of a passive says what it is about. The first kind that its text fits counts.
type Colour = { name: string; value: string };

const COLOURS: (Colour & { about: RegExp })[] = [
  { name: "fire", about: /\b(fire|ignite|burn)/i, value: "#d8703a" },
  { name: "cold", about: /\b(cold|freeze|frozen|chill)/i, value: "#6fb1d8" },
  { name: "lightning", about: /\b(lightning|shock|electrocut)/i, value: "#d9c158" },
  { name: "chaos", about: /\b(chaos|poison|wither)/i, value: "#9a6cc4" },
  { name: "crit", about: /\bcritical/i, value: "#e08e45" },
  { name: "life", about: /\b(life|leech|recoup)/i, value: "#c2544a" },
  { name: "spell", about: /\b(energy shield|mana|spell|cast)/i, value: "#5f86c9" },
  { name: "evasion", about: /\b(evasion|deflect|movement|projectile|bow)/i, value: "#74ad62" },
  { name: "armour", about: /\b(armour|block|stun|physical|totem|warcr)/i, value: "#b08457" },
  { name: "attack", about: /\b(attack|melee|accuracy|quarterstaff|weapon|damage)/i, value: "#c9a067" },
];
const OTHER: Colour = { name: "other", value: "#8f8570" };

export function colourOf(stats: string[]): Colour {
  const text = stats.join(" ");
  return COLOURS.find(({ about }) => about.test(text)) ?? OTHER;
}
