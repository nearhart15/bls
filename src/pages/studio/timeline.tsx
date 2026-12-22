import { useState } from "react";
import { type Game, avg, sd, fmt, key, label, unique } from "./model";

import { type Data, colors } from "./chart-data";

export function Timeline({ a, b, rival }: Data) {
  const [zoom, setZoom] = useState([0, a.length - 1]),
    [start, drag] = useState<number | null>(null),
    [cursor, hover] = useState<number | null>(null);
  const [windows, toggle] = useState([10]),
    [band, shade] = useState(true);
  const games = a.slice(zoom[0], zoom[1] + 1);
  const ix = cursor ?? games.length - 1,
    g = games[ix] ?? games[0];
  const x = (i: number) => (games.length === 1 ? 427 : 45 + (760 * i) / (games.length - 1)),
    y = (v: number) => 246 - v * 0.74;
  const rolling = (i: number, n: number) => a.slice(Math.max(0, i + zoom[0] + 1 - n), i + zoom[0] + 1);
  const at = (client: number, rect: DOMRect) =>
    Math.round(
      Math.min(1, Math.max(0, (((client - rect.left) / rect.width) * 830 - 45) / 760)) * (games.length - 1),
    );
  const points = games.map((_, i) => {
    const s = rolling(i, 10);
    return [avg(s), sd(s)];
  });
  const edge = (dir: number) =>
    points.map(([v, d], i) => x(i) + "," + y(Math.min(300, Math.max(0, v + dir * d))));
  const other = b.filter((p) => p.date >= games[0].date && p.date <= games[games.length - 1].date);
  const dates = unique(games.map((p) => p.date));
  const byDate = new Map<string, Game[]>();
  for (const p of other) {
    const row = byDate.get(p.date);
    if (row) row.push(p);
    else byDate.set(p.date, [p]);
  }
  const best = Math.max(...a.map((p) => p.score));
  return (
    <article className="wide">
      <div className="line">
        <h2>{a[0].name} · Scoring timeline</h2>
        <div className="tools">
          {[5, 10, 20].map((n, i) => (
            <button
              key={n}
              disabled={a.length < n}
              aria-pressed={windows.includes(n)}
              onClick={() => {
                toggle(windows.includes(n) ? windows.filter((m) => m !== n) : [...windows, n]);
              }}
            >
              <span className="series-key" style={{ background: colors[i] }} aria-hidden="true" />
              {n} avg
            </button>
          ))}
          <button
            aria-pressed={band}
            onClick={() => {
              shade(!band);
            }}
          >
            ± σ
          </button>
          <button
            disabled={games.length === a.length}
            onClick={() => {
              setZoom([0, a.length - 1]);
              hover(null);
            }}
          >
            Reset zoom
          </button>
        </div>
      </div>
      <p>Drag across games to zoom · Select a dot to inspect · Rings mark 200+ · Star marks range high</p>
      <svg
        className="timeline"
        viewBox="0 0 830 276"
        role="img"
        aria-label="Scratch scores in game order"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const i = at(e.clientX, e.currentTarget.getBoundingClientRect());
          drag(i);
          hover(i);
        }}
        onPointerMove={(e) => {
          hover(at(e.clientX, e.currentTarget.getBoundingClientRect()));
        }}
        onPointerCancel={() => {
          drag(null);
        }}
        onPointerUp={(e) => {
          if (start === null) return;
          const i = at(e.clientX, e.currentTarget.getBoundingClientRect());
          if (Math.abs(i - start) > 1) {
            setZoom([zoom[0] + Math.min(i, start), zoom[0] + Math.max(i, start)]);
            hover(null);
          } else hover(i);
          drag(null);
        }}
      >
        {[0, 50, 100, 150, 200, 250, 300].map((v) => (
          <g key={v}>
            <path d={"M45 " + y(v) + "h760"} stroke="var(--bb-line)" />
            <text x="6" y={y(v) + 5}>
              {v}
            </text>
          </g>
        ))}
        {band && (
          <polygon points={[...edge(1), ...edge(-1).reverse()].join(" ")} fill={colors[0]} fillOpacity={0.14} />
        )}
        <polyline
          points={games.map((p, i) => x(i) + "," + y(p.score)).join(" ")}
          fill="none"
          stroke="var(--bb-muted)"
          strokeOpacity={0.35}
        />
        {[5, 10, 20].map(
          (n, j) =>
            windows.includes(n) && (
              <polyline
                key={n}
                points={games
                  .map((_, i) => (i + zoom[0] >= n - 1 ? x(i) + "," + y(avg(rolling(i, n))) : ""))
                  .join(" ")}
                stroke={colors[j]}
                strokeWidth="3"
                fill="none"
              />
            ),
        )}
        {other.length > 0 && (
          <polyline
            stroke="var(--lab-rival)"
            strokeWidth="2.5"
            strokeDasharray="5 3"
            fill="none"
            points={dates
              .map((d) => {
                const on = byDate.get(d) ?? [];
                return on.length ? x(games.findIndex((p) => p.date === d)) + "," + y(avg(on)) : "";
              })
              .join(" ")}
          />
        )}
        {games.map((p, i) => (
          <g key={key(p)}>
            <circle
              cx={x(i)}
              cy={y(p.score)}
              r={ix === i ? 6 : 3.6}
              fill={ix === i ? "var(--bb-text)" : colors[0]}
              stroke={p.score >= 200 ? colors[2] : "var(--bb-surface)"}
              strokeWidth="1.6"
            />
            {p.score === best && (
              <text x={x(i) - 6} y={y(best) - 9}>
                ★
              </text>
            )}
          </g>
        ))}
        <path d={"M" + x(ix) + " 24V246"} stroke="var(--bb-text)" strokeDasharray="3 4" opacity=".55" />
        <g
          transform={
            "translate(" +
            Math.min(720, Math.max(46, x(ix) - 43)) +
            " " +
            (y(g.score) < 53 ? y(g.score) + 12 : y(g.score) - 35) +
            ")"
          }
        >
          <rect width="88" height="24" rx="6" fill="var(--bb-surface)" stroke="var(--bb-accent)" />
          <text x="44" y="17" textAnchor="middle">
            G{g.slot} · {g.score}
          </text>
        </g>
        {start !== null && (
          <rect
            x={x(Math.min(start, ix))}
            width={Math.abs(x(ix) - x(start))}
            y={24}
            height={222}
            fill={colors[0]}
            fillOpacity={0.2}
          />
        )}
        <text x={45} y={271}>
          {games[0].date}
        </text>
        <text x={805} y={271} textAnchor="end">
          {games[games.length - 1].date}
        </text>
      </svg>
      <div className="line">
        <select
          aria-label="Game to inspect"
          value={ix}
          onChange={(e) => {
            hover(Number(e.target.value));
          }}
        >
          {games.map((p, i) => (
            <option key={key(p)} value={i}>
              {label(p)}
            </option>
          ))}
        </select>
        <small>
          {windows
            .filter((n) => n <= ix + zoom[0] + 1)
            .map((n) => n + " avg " + fmt(avg(rolling(ix, n))))
            .join(" · ")}{" "}
          {band && " · Band shows ±1 SD over up to 10 games"}
        </small>
        <strong aria-live="polite">
          {g.score} pins · {fmt(g.score - avg(a))} vs range average
        </strong>
      </div>
      {rival && <p>Dashed line · {rival} average on shared dates. See Compare for independent histories.</p>}
    </article>
  );
}
