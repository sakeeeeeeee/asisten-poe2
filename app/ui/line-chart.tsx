// One line over the levels, with what it is measured against. The line marks the level that the player has chosen.
import { useState } from "preact/hooks";

type Props = {
  title: string;
  levels: number[];
  /** null: there is no number at that level. */
  values: (number | null)[];
  /** What the line should reach, at every level. name: how it is called next to the title. */
  target: { values: (number | null)[]; name: string; /** The same at every level, so its number says nothing. */ isFixed?: boolean };
  /** The place of the chosen level. */
  at: number;
  onPick: (at: number) => void;
  format: (value: number) => string;
};

const [WIDTH, HEIGHT, LEFT, RIGHT, TOP, BOTTOM] = [330, 132, 44, 10, 10, 22];
const [LINE, GAP] = ["#d98a1f", "#c2472a"];

/** The first round number that is not under it. Half of it is on the axis too, so that one has to be easy to read as well. */
function niceTop(value: number): number {
  if (value <= 0) return 1;
  const size = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 3, 4, 6, 8, 10].map((one) => one * size).find((one) => one >= value)!;
}

export function LineChart({ title, levels, values, target, at, onPick, format }: Props) {
  const [peek, setPeek] = useState<number | null>(null);
  const shown = peek ?? at;
  const top = niceTop(Math.max(...[...values, ...target.values].map((one) => one ?? 0)));
  const x = (i: number) => LEFT + ((levels[i] - levels[0]) / Math.max(1, levels.at(-1)! - levels[0])) * (WIDTH - LEFT - RIGHT);
  const y = (value: number) => TOP + (1 - value / top) * (HEIGHT - TOP - BOTTOM);
  const pathOf = (list: (number | null)[]) => list.reduce((path, one, i) => (one === null ? path : `${path}${path === "" || list[i - 1] === null ? "M" : "L"}${x(i).toFixed(1)} ${y(one).toFixed(1)}`), "");
  // Between the line and what it should reach, where it is under that.
  const short = levels.map((_, i) => i).filter((i) => values[i] !== null && target.values[i] !== null);
  const gap = short.length > 1 ? `M${short.map((i) => `${x(i).toFixed(1)} ${y(Math.max(values[i]!, target.values[i]!)).toFixed(1)}`).join("L")}L${short.toReversed().map((i) => `${x(i).toFixed(1)} ${y(values[i]!).toFixed(1)}`).join("L")}Z` : "";
  const placeOf = (event: PointerEvent & { currentTarget: SVGSVGElement }) => {
    const box = event.currentTarget.getBoundingClientRect();
    const wanted = ((event.clientX - box.left) / box.width) * WIDTH;
    return levels.reduce((best, _, i) => (Math.abs(x(i) - wanted) < Math.abs(x(best) - wanted) ? i : best), 0);
  };
  const ticks = [0, top / 2, top];
  const marks = [0, Math.round((levels.length - 1) / 3), Math.round((2 * (levels.length - 1)) / 3), levels.length - 1].filter((one, i, all) => all.indexOf(one) === i);
  const value = values[shown];
  const wanted = target.values[shown];
  return (
    <figure class="chart">
      <figcaption>
        <b>{title}</b>
        <span class="keys small"><span><i class="solid" />punyamu</span><span><i class="dashed" />{target.name}</span></span>
        <span class="small num now">Level {levels[shown]}: <b>{value === null ? "–" : format(value)}</b>{wanted !== null && !target.isFixed && <span class="dim"> dari {format(wanted)}</span>}</span>
      </figcaption>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`${title} dari level ${levels[0]} sampai ${levels.at(-1)}. Angkanya ada di tabel di bawah.`}
        onPointerMove={(event) => {
          setPeek(placeOf(event));
          if (event.buttons === 1) onPick(placeOf(event));
        }}
        onPointerDown={(event) => onPick(placeOf(event))} onPointerLeave={() => setPeek(null)}
      >
        {ticks.map((one) => (
          <g key={one}>
            <line class="grid" x1={LEFT} x2={WIDTH - RIGHT} y1={y(one)} y2={y(one)} />
            <text x={LEFT - 7} y={y(one)} text-anchor="end" dominant-baseline="middle">{format(one)}</text>
          </g>
        ))}
        {marks.map((i) => <text key={i} x={x(i)} y={HEIGHT - 5} text-anchor={i === levels.length - 1 ? "end" : "middle"}>{levels[i]}</text>)}
        <path d={gap} fill={GAP} opacity={0.17} />
        <path class="target" d={pathOf(target.values)} />
        <path class="line" d={pathOf(values)} stroke={LINE} />
        <line class="cross" x1={x(at)} x2={x(at)} y1={TOP} y2={HEIGHT - BOTTOM} />
        {peek !== null && peek !== at && <line class="cross peek" x1={x(peek)} x2={x(peek)} y1={TOP} y2={HEIGHT - BOTTOM} />}
        {value !== null && <circle cx={x(shown)} cy={y(value)} r={4.5} fill={LINE} />}
      </svg>
    </figure>
  );
}
