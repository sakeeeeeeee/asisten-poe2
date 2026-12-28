// Lines like those in logs/Client.txt of the game, with made-up names.

type Baris =
  | [jam: string, kind: "login"]
  | [jam: string, kind: "area", area: string, level: number]
  | [jam: string, kind: "level", who: string, className: string, level: number]
  | [jam: string, kind: "points", points: number]
  | [jam: string, kind: "slain", who: string]
  | [jam: string, kind: "raw", text: string];

const HARI = "2026/12/28";
/** The log has the time of the computer. */
export const waktu = (jam: string, hari = HARI) => new Date(`${hari.replaceAll("/", "-")}T${jam}`).getTime();

const isi = (baris: Baris): string => {
  switch (baris[1]) {
    case "login": return "[INFO Client 1234] Async connecting to sng.login.pathofexile2.com:21360";
    case "area": return `[DEBUG Client 1234] Generating level ${baris[3]} area "${baris[2]}" with seed 2866120475`;
    case "level": return `[INFO Client 1234] : ${baris[2]} (${baris[3]}) is now level ${baris[4]}`;
    case "points": return `[INFO Client 1234] : You have received ${baris[2]} Passive Skill Point${baris[2] === 1 ? "" : "s"}.`;
    case "slain": return `[INFO Client 1234] : ${baris[2]} has been slain.`;
    case "raw": return `[INFO Client 1234] ${baris[2]}`;
  }
};
export const log = (baris: Baris[], hari = HARI): string => baris.map((b, i) => `${hari} ${b[0]} ${7_000_000 + i} cffb0719 ${isi(b)}\r\n`).join("");
