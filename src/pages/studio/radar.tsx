import { type Game, avg, sd, fmt, pct, frameStats } from "./model";

import { type Data, colors } from "./chart-data";

export function Radar({ a, b, rival }: Data) {
  const names = ["Strike", "Spare", "Single pin", "First ball", "Clean", "Consistency"];
  function metrics(gs: Game[]) {
    const f = frameStats(gs.flatMap((g) => g.frames));
    return [
      f.strike,
      f.spare,
      f.single,
      f.first * 10,
      f.clean,
      gs.length > 1 ? 100 * Math.max(0, 1 - sd(gs) / avg(gs)) : NaN,
    ];
  }
  const xy = (i: number, v: number) => [
    200 + Math.sin((i * Math.PI) / 3) * v,
    135 - Math.cos((i * Math.PI) / 3) * v,
  ];
  const ring = (values: number[]) => values.map((v, i) => xy(i, v).join(",")).join(" ");
  return (
    <article>
      <h2>Bowling profile</h2>
      <svg
        className="radar"
        viewBox="0 0 400 270"
        role="img"
        aria-label="Six bowling metrics, higher is better"
      >
        {[25, 50, 75, 100].map((v) => (
          <polygon key={v} points={ring(names.map(() => v))} fill="none" stroke="var(--bb-line)" />
        ))}
        {names.map((n, i) => {
          const [x, y] = xy(i, 125);
          return (
            <text key={n} x={x} y={y + 5} textAnchor="middle">
              {n}
            </text>
          );
        })}
        {[a, b].map((gs, j) => {
          const values = metrics(gs);
          return (
            gs.length > 0 && (
              <g key={j}>
                {values.every(Number.isFinite) && (
                  <polygon
                    points={ring(values)}
                    stroke={colors[j]}
                    strokeWidth="2"
                    fill={colors[j]}
                    fillOpacity={0.13}
                  />
                )}
                {values.map(
                  (v, i) =>
                    Number.isFinite(v) && (
                      <circle key={i} cx={xy(i, v)[0]} cy={xy(i, v)[1]} r="4" fill={colors[j]} />
                    ),
                )}
              </g>
            )
          );
        })}
      </svg>
      {[a, b].map(
        (gs, j) =>
          gs.length > 0 && (
            <p key={j}>
              <span className="series-key" style={{ background: colors[j] }} aria-hidden="true" />
              {j ? rival : gs[0].name} ·{" "}
              {metrics(gs)
                .map((v, i) => names[i] + " " + (i === 3 ? fmt(v / 10) : pct(v)))
                .join(" · ")}
            </p>
          ),
      )}
      <small>
        First ball out of 10 · Consistency = 100 × (1 − σ / average), floored at zero · Missing axes stay blank.
      </small>
    </article>
  );
}
