// The pictures for the card: Japanese woodblock prints of the 19th century that are in the public domain. Where each file comes from is in
// packaging/kartu/README.md. The colours of a card follow its picture.
import type { Rarity, Resist } from "../../core/types.ts";

/** How wide the picture is on the card. */
export const ART_WIDTH = 940;

export type Look = {
  kind: "paper" | "night";
  /** The colours behind everything, from top to bottom. */
  ground: string[];
  text: string;
  dim: string;
  line: string;
  /** The passives that the character does not have. */
  faint: string;
  red: string;
  number: string;
  /** The name of the character, and what is written under it on a picture. */
  name: string;
  about: string;
  mark: string;
  life: string;
  shield: string;
  hitLabel: string;
  rarity: Record<Rarity, string>;
  element: Record<Resist, string>;
};

const PAPER: Look = {
  kind: "paper", ground: ["#dfd3ba"], text: "#1b1613", dim: "#665947", line: "rgba(27,22,19,.34)", faint: "rgba(27,22,19,.2)", red: "#b5322c", number: "#b5322c", name: "#1b1613", about: "#1b1613", mark: "rgba(27,22,19,.6)",
  life: "#b5322c", shield: "#1d4f82", hitLabel: "#1d4f82",
  rarity: { NORMAL: "#1b1613", MAGIC: "#2b4c9b", RARE: "#725400", UNIQUE: "#a2441a", RELIC: "#3d6b2f" },
  element: { Fire: "#c0432a", Cold: "#1d6fa8", Lightning: "#a97c00", Chaos: "#7d3f8c" },
};
const NIGHT: Look = {
  kind: "night", ground: ["#2c3036", "#212429", "#1b1c1f"], text: "#f1e6cd", dim: "#a9a89c", line: "rgba(233,220,190,.26)", faint: "rgba(233,220,190,.17)", red: "#c8402f", number: "#f4ead2", name: "#f4ead2", about: "#d5ccb6", mark: "rgba(233,220,190,.5)",
  life: "#e27a62", shield: "#8fb0c4", hitLabel: "#4d7186",
  rarity: { NORMAL: "#f1e6cd", MAGIC: "#a3bdf0", RARE: "#ecc96e", UNIQUE: "#ef9a5c", RELIC: "#9ccc7c" },
  element: { Fire: "#e8714a", Cold: "#83b9d6", Lightning: "#e6c25a", Chaos: "#b98ac6" },
};

export type Art = {
  id: string;
  /** What is on it, and who made it. */
  title: string;
  credit: string;
  /** Whose card gets it when the player has not chosen one. */
  className: string | null;
  look: Look;
  /** Paper: the colour that runs along the top of the print goes on over the card. from, to: where to look for it. */
  band?: { from: number; to: number; height: number };
  /** Night: where the name goes on the picture, when that is not at the bottom. */
  titleAt?: number;
  /** Night: the picture is dark enough behind the name. */
  isCalm?: boolean;
};

export const ARTS: Art[] = [
  { id: "lu", title: "Lu Zhishen, biksu bertato", credit: "Utagawa Kuniyoshi, 1843–47", className: "Monk", look: { ...PAPER, name: "#f6ecd4", about: "#f6ecd4" }, band: { from: 660, to: 800, height: 240 } },
  { id: "benkei", title: "Benkei melawan ombak", credit: "Tsukioka Yoshitoshi, 1886", className: null, look: NIGHT, titleAt: 1000, isCalm: true },
  { id: "asahina", title: "Asahina dan gada besinya", credit: "Utagawa Kuniyoshi, 1843–44", className: "Warrior", look: PAPER },
  { id: "hangaku", title: "Hangaku, pemanah berkuda", credit: "Tsukioka Yoshitoshi, 1885", className: "Ranger", look: { ...PAPER, ground: ["#dccfa8"] } },
  { id: "huarong", title: "Hua Rong memanah angsa", credit: "Utagawa Kuniyoshi, 1827–30", className: null, look: PAPER },
  { id: "tomoe", title: "Tomoe dengan naginata", credit: "Tsukioka Yoshitoshi, 1875–76", className: "Huntress", look: PAPER },
  { id: "komagine", title: "Komagine menodongkan pistol", credit: "Tsukioka Yoshitoshi, 1868", className: "Mercenary", look: { ...NIGHT, ground: ["#39393a", "#2b2b2c", "#222223"] } },
  { id: "kerangka", title: "Kerangka raksasa Takiyasha", credit: "Utagawa Kuniyoshi, 1845–46", className: "Witch", look: { ...NIGHT, ground: ["#302a27", "#231f1d", "#1a1716"] } },
  { id: "takiyasha", title: "Takiyasha membaca mantra", credit: "Utagawa Kuniyoshi, 1845–46", className: "Sorceress", look: { ...NIGHT, ground: ["#2e282a", "#221d1f", "#191517"] } },
  { id: "gongsun", title: "Gongsun Sheng dan naganya", credit: "Utagawa Kuniyoshi, 1827–30", className: "Druid", look: { ...NIGHT, ground: ["#262d2e", "#1c2223", "#15191a"] } },
];

/** A picture that the player chose from a file: nothing is known about its colours. */
export const OWN_ART: Art = { id: "own", title: "Gambar sendiri", credit: "", className: null, look: NIGHT };

export const artFor = (className: string): Art => ARTS.find((art) => art.className === className) ?? ARTS[0];
