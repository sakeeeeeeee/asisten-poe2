// Writing and small drawings on the canvas of the card.

export const TEXT = "Barlow";
export const NARROW = "Barlow Condensed";
/** The weights that the card uses. They have to be there before the canvas can use them. */
export const FACES = [[500, TEXT], [600, TEXT], [700, TEXT], [800, TEXT], [500, NARROW], [800, NARROW]] as const;

type Style = { weight?: number; size: number; family?: string; color: string; align?: CanvasTextAlign; spacing?: number };

export const font = (weight: number, size: number, family: string = TEXT) => `${weight} ${size}px "${family}"`;

export class Pen {
  readonly c: CanvasRenderingContext2D;

  constructor(c: CanvasRenderingContext2D) {
    this.c = c;
    c.lineCap = c.lineJoin = "round";
  }

  measure(text: string, face: string): number {
    this.c.font = face;
    return this.c.measureText(text).width;
  }

  /** x, y: where the line starts, or ends when it is aligned to the right. Returns how wide it became. */
  write(text: string, x: number, y: number, { weight = 500, size, family = TEXT, color, align = "left", spacing = 0 }: Style): number {
    const { c } = this;
    [c.font, c.fillStyle, c.textAlign, c.letterSpacing] = [font(weight, size, family), color, align, `${spacing}px`];
    c.fillText(text, x, y);
    const { width } = c.measureText(text);
    [c.textAlign, c.letterSpacing] = ["left", "0px"];
    return width;
  }

  /** The largest size, down to least, that fits. */
  sizeFor(text: string, room: number, weight: number, size: number, least: number, family: string = TEXT): number {
    let fitting = size;
    while (fitting > least && this.measure(text, font(weight, fitting, family)) > room) fitting--;
    return fitting;
  }

  /** The text in at most `most` lines. What does not fit then ends with an ellipsis. */
  wrap(text: string, room: number, face: string, most: number): string[] {
    const rows: string[] = [];
    let rest = text.split(" ");
    while (rest.length > 0 && rows.length < most) {
      let count = rest.length;
      while (count > 1 && this.measure(rest.slice(0, count).join(" "), face) > room) count--;
      rows.push(rest.slice(0, count).join(" "));
      rest = rest.slice(count);
    }
    let last = rows.at(-1) ?? "";
    if (rest.length > 0 || this.measure(last, face) > room) {
      while (last.length > 1 && this.measure(`${last}…`, face) > room) last = last.slice(0, -1).trimEnd();
      rows[rows.length - 1] = `${last}…`;
    }
    return rows;
  }

  rule(x: number, y: number, width: number, color: string): void {
    this.c.fillStyle = color;
    this.c.fillRect(x, y, width, 2);
  }

  /** One of SIGNS. x, y: its upper left corner. */
  sign(name: SignName, x: number, y: number, size: number, color: string): void {
    const { c } = this;
    c.save();
    c.translate(x, y);
    if (name === "Cold") {
      [c.strokeStyle, c.lineWidth] = [color, size * 0.095];
      c.translate(size / 2, size / 2);
      const r = size / 2;
      for (let i = 0; i < 6; i++) {
        c.rotate(Math.PI / 3);
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(0, -r);
        c.moveTo(-r * 0.32, -r * 0.86);
        c.lineTo(0, -r * 0.56);
        c.lineTo(r * 0.32, -r * 0.86);
        c.stroke();
      }
    } else {
      c.scale(size / 24, size / 24);
      c.fillStyle = color;
      c.fill(new Path2D(SIGNS[name]), "evenodd");
    }
    c.restore();
  }
}

export type SignName = keyof typeof SIGNS | "Cold";
/** Drawn on a field of 24. */
const SIGNS = {
  life: "M12 21C5 15.500 2.500 12 2.500 8.400 2.500 5.400 4.800 3.200 7.500 3.200c1.800 0 3.500 1 4.500 2.600 1-1.600 2.700-2.600 4.500-2.600 2.700 0 5 2.200 5 5.200 0 3.600-2.500 7.100-9.500 12.600z",
  shield: "M12 2l8 3v6.500c0 5-3.400 8.700-8 10.500-4.600-1.800-8-5.500-8-10.500V5z",
  Physical: "M12 1.500l2.400 6.200 6.400-2-3.300 5.800 5 4.300-6.600.600.300 6.600-4.200-5.100-4.200 5.100.300-6.600-6.600-.600 5-4.300-3.300-5.800 6.400 2z",
  Fire: "M12.500 2c.600 3.400 5.500 5.600 5.500 11.200A6 6 0 0 1 12 22a6.200 6.200 0 0 1-6-6.500c0-2.900 1.700-4.300 2.600-6.300.700 1.100 1.400 1.700 2.300 2C11 8 10.800 5 12.500 2z",
  Lightning: "M13.500 1.500L4.500 13.500h6l-1.500 9 10-13h-6.500z",
  Chaos: "M12 2a9 9 0 0 0-9 9c0 3.200 1.500 5.500 3.500 7V22h11v-4c2-1.500 3.500-3.800 3.500-7a9 9 0 0 0-9-9zM8.500 9.500a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM11 17l1-2.500 1 2.500z",
};
