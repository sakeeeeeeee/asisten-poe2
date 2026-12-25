// Items as the game copies them with Ctrl+C.

/** Cinder Coil, the ring that reference-ring-swapped.xml wears as Ring 1. */
export const ringFire30 = `Item Class: Rings
Rarity: Rare
Cinder Coil
Iron Ring
--------
Item Level: 41
--------
Adds 1 to 4 Physical Damage to Attacks (implicit)
--------
+30% to Fire Resistance
`;

/** The same ring as the game copies it with "Advanced Mod Descriptions" turned on. */
export const ringAdvanced = `Item Class: Rings
Rarity: Rare
Cinder Coil
Iron Ring
--------
Item Level: 41
--------
{ Implicit Modifier — Damage, Physical, Attack }
Adds 1 to 4 Physical Damage to Attacks (implicit)
--------
{ Suffix Modifier "of the Furnace" (Tier: 3) — Elemental, Fire, Resistance }
+30(26-30)% to Fire Resistance
`;

/** As PoB writes a ring that it imported from the player's account: two prefixes and two suffixes. */
export const ringImpor = `Rarity: RARE
Mind Whorl
Iron Ring
Crafted: true
Prefix: {range:0}AddedLightningDamage2
Prefix: {range:0.5}IncreasedMana1
Prefix: None
Suffix: {range:0.25}FireResist1
Suffix: {range:0.5}LifeRegeneration1
Suffix: None
Item Level: 8
LevelReq: 6
Implicits: 1
Adds 1 to 4 Physical Damage to Attacks
{prefix}{range:0}Adds 1 to (10-15) Lightning damage to Attacks
{prefix}{range:0.5}+(10-14) to maximum Mana
{suffix}{range:0.25}+(6-10)% to Fire Resistance
{suffix}{range:0.5}(1-2) Life Regeneration per second
`;

/** As the game copied it, with "Advanced Mod Descriptions". PoB does not count the implicit. */
export const bowAdvanced = `Item Class: Bows
Rarity: Rare
Damnation Guide
Warden Bow
--------
Physical Damage: 12-20
Elemental Damage: 2-4 (fire), 1-17 (lightning)
Critical Hit Chance: 5.00%
Attacks per Second: 1.15
--------
Requires: Level 11, 23 Dex
--------
Item Level: 11
--------
{ Implicit Modifier }
Projectile Attacks have 26(25-35)% chance to Chain
--------
{ Prefix Modifier "Heated" (Tier: 10) — Damage, Elemental, Fire, Attack }
Adds 2(1-2) to 4(3-5) Fire Damage
{ Prefix Modifier "Buzzing" (Tier: 9) — Damage, Elemental, Lightning, Attack }
Adds 1 to 17(13-19) Lightning Damage
{ Suffix Modifier "of the Mongoose" (Tier: 8) — Attribute }
+5(5-8) to Dexterity
`;

/** Copies the ring on the other hand. Common on real characters, and with an apostrophe in its name. */
export const kalandrasTouch = `Item Class: Rings
Rarity: Unique
Kalandra's Touch
Ring
--------
Item Level: 82
--------
Reflects opposite Ring
--------
Power is a matter of perspective.
--------
Mirrored
`;

/** One line that PoB does not know at all. */
export const ringDenganBarisNgawur = ringFire30 + "Grants a Tiny Hat to nearby Goats\n";

export const ringBaseNgawur = ringFire30.replace("Iron Ring", "Goat Ring");

export const amulet = `Item Class: Amulets
Rarity: Magic
Hale Crimson Amulet
--------
Requires: Level 5
--------
Item Level: 20
--------
4 Life Regeneration per second (implicit)
--------
+25 to maximum Life
`;

export const helmTanpaQuality = `Item Class: Helmets
Rarity: Rare
Doom Veil
Oak Mask
--------
Evasion Rating: 115
Energy Shield: 67 (augmented)
--------
Requires: Level 45, 36 Dex, 36 Int
--------
Item Level: 40
--------
+30 to maximum Energy Shield
+41 to maximum Life
`;

export const helmQuality10 = helmTanpaQuality.replace(
  "Evasion Rating: 115\nEnergy Shield: 67",
  "Quality: +10% (augmented)\nEvasion Rating: 126 (augmented)\nEnergy Shield: 74",
);

/** The same helmet with an empty socket, and with a Desert Rune in it. */
export const helmSoketKosong = helmTanpaQuality.replace("Item Level:", "Sockets: S \n--------\nItem Level:");
export const helmDenganRune = helmSoketKosong.replace("+30 to", "+14% to Fire Resistance (rune)\n--------\n+30 to");

/** The helmet that is worn, with quality and a rune, when a new helmet has neither. */
export const helmQuality10DenganRune = helmDenganRune.replace(
  "Evasion Rating: 115\nEnergy Shield: 67",
  "Quality: +10% (augmented)\nEvasion Rating: 126 (augmented)\nEnergy Shield: 74",
);

/** Needs level 45, 41 Dexterity and 41 Intelligence. */
export const body = weapon("Body Armours", "Ascetic Garb", "+84 to maximum Life");

export const charm = weapon("Charms", "Thawing Charm", "15% increased Duration").replace("Rarity: Rare\nTest Subject", "Rarity: Normal");

export const quarterstaff = weapon("Quarterstaves", "Barbarous Quarterstaff", "Adds 21 to 40 Physical Damage");
export const greathammer = weapon("Two Hand Maces", "Ironwood Greathammer", "Adds 21 to 40 Physical Damage");
export const mace = weapon("One Hand Maces", "Wooden Club", "Adds 11 to 20 Physical Damage", "+24 to Strength");
export const bow = weapon("Bows", "Gemini Bow", "Adds 11 to 20 Physical Damage");
export const wand = weapon("Wands", "Dueling Wand", "34% increased Spell Damage", "+17 to Intelligence");
export const sceptre = weapon("Sceptres", "Rattling Sceptre", "+19 to Intelligence");
export const quiver = weapon("Quivers", "Toxic Quiver", "+52 to maximum Life", "Adds 5 to 9 Fire damage to Attacks");
export const shield = weapon("Shields", "Splintered Tower Shield", "+60 to maximum Life", "+20% to Fire Resistance");

function weapon(itemClass: string, base: string, ...mods: string[]): string {
  return `Item Class: ${itemClass}
Rarity: Rare
Test Subject
${base}
--------
Item Level: 60
--------
${mods.join("\n")}
`;
}

/** The same item, also granting a skill, for example "Level 3 Chaos Bolt". */
export function grants(skill: string, item: string): string {
  return item.replace("Item Level: 60\n--------\n", (header) => `${header}Grants Skill: ${skill}\n--------\n`);
}

/** A sceptre with an aura that gives fire resistance. */
export const purityOfFire = grants("Level 11 Purity of Fire", weapon("Sceptres", "Shrine Sceptre", "+19 to Intelligence"));

/** A wand whose spell gets stronger with the level. */
export const chaosWand = (level: number) =>
  grants(`Level ${level} Chaos Bolt`, weapon("Wands", "Withered Wand", "+17 to Intelligence"));

/** The same item as the game copies it when the character does not meet its requirements. */
export const belumBisaDipakai = (item: string) =>
  item.replace(/^Rarity: .*\n/m, (line) => `${line}You cannot use this item. Its stats will be ignored\n--------\n`);

export const flask = `Item Class: Life Flasks
Rarity: Normal
Lesser Life Flask
--------
Recovers 50 Life over 3 Seconds
Consumes 10 of 60 Charges on use
Currently has 60 Charges
--------
Item Level: 5
--------
Right click to drink. Can only hold charges while in belt. Refill at Wells or by killing monsters.
`;

export const jewel = `Item Class: Jewels
Rarity: Magic
Vivid Ruby
--------
Item Level: 40
--------
12% increased Fire Damage
--------
Place into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.
`;

/** A flask with more life than most characters have at the start. */
export const flaskBagus = `Item Class: Life Flasks
Rarity: Magic
Saturated Greater Life Flask of the Apprentice
--------
Recovers 168 (augmented) Life over 3 Seconds
Consumes 9 (augmented) of 60 Charges on use
Currently has 60 Charges
--------
Requires: Level 10
--------
Item Level: 14
--------
40% increased Amount Recovered
15% reduced Charges per use
Grants 20% of Life Recovery to Minions
--------
Right click to drink. Can only hold charges while in belt. Refill at Wells or by killing monsters.
`;
