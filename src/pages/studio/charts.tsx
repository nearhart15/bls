import { useState } from "react";
import {
  type Game,
  avg,
  sd,
  fmt,
  pct,
  frameStats,
  key,
  label,
  series,
  sum,
  unique,
} from "./model";

export interface Data {
  a: Game[];
  b: Game[];
  rival: string;
}
const colors = [
  "var(--lab-primary)",
  "var(--lab-secondary)",
  "var(--lab-third)",
];
export function Timeline({ a, b, rival }: Data) {
  const [zoom, setZoom] = useState([0, a.length - 1]),
    [start, drag] = useState<number | null>(null),
    [cursor, hover] = useState<number | null>(null);
  const [windows, toggle] = useState([10]),
    [band, shade] = useState(true);
  const games = a.slice(zoom[0], zoom[1] + 1);
  const ix = cursor ?? games.length - 1,
    g = games[ix] ?? games[0];
  const x = (i: number) =>
      games.length === 1 ? 427 : 45 + (760 * i) / (games.length - 1),
    y = (v: number) => 246 - v * 0.74;
  const rolling = (i: number, n: number) =>
    a.slice(Math.max(0, i + zoom[0] + 1 - n), i + zoom[0] + 1);
  const at = (client: number, rect: DOMRect) =>
    Math.round(
      Math.min(
        1,
        Math.max(0, (((client - rect.left) / rect.width) * 830 - 45) / 760),
      ) *
        (games.length - 1),
    );
  const points = games.map((_, i) => {
    const s = rolling(i, 10);
    return [avg(s), sd(s)];
  });
  const edge = (dir: number) =>
    points.map(
      ([v, d], i) => x(i) + "," + y(Math.min(300, Math.max(0, v + dir * d))),
    );
  const other = b.filter(
    (p) => p.date >= games[0].date && p.date <= games[games.length - 1].date,
  );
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
                toggle(
                  windows.includes(n)
                    ? windows.filter((m) => m !== n)
                    : [...windows, n],
                );
              }}
            >
              <span
                className="series-key"
                style={{ background: colors[i] }}
                aria-hidden="true"
              />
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
      <p>
        Drag across games to zoom · Select a dot to inspect · Rings mark 200+ ·
        Star marks range high
      </p>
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
            setZoom([
              zoom[0] + Math.min(i, start),
              zoom[0] + Math.max(i, start),
            ]);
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
          <polygon
            points={[...edge(1), ...edge(-1).reverse()].join(" ")}
            fill={colors[0]}
            fillOpacity={0.14}
          />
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
                  .map((_, i) =>
                    i + zoom[0] >= n - 1
                      ? x(i) + "," + y(avg(rolling(i, n)))
                      : "",
                  )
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
                return on.length
                  ? x(games.findIndex((p) => p.date === d)) + "," + y(avg(on))
                  : "";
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
        <path
          d={"M" + x(ix) + " 24V246"}
          stroke="var(--bb-text)"
          strokeDasharray="3 4"
          opacity=".55"
        />
        <g
          transform={
            "translate(" +
            Math.min(720, Math.max(46, x(ix) - 43)) +
            " " +
            (y(g.score) < 53 ? y(g.score) + 12 : y(g.score) - 35) +
            ")"
          }
        >
          <rect
            width="88"
            height="24"
            rx="6"
            fill="var(--bb-surface)"
            stroke="var(--bb-accent)"
          />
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
      {rival && (
        <p>
          Dashed line · {rival} average on shared dates. See Compare for
          independent histories.
        </p>
      )}
    </article>
  );
}
export function Histogram({ a, b, rival }: Data) {
  const [cut, set] = useState(200);
  const averages = [avg(a), avg(b)];
  const bins = Array.from({ length: 15 }, (_, i) => i * 20);
  const freq = (gs: Game[], low: number) =>
    gs.filter((g) => g.score >= low && (g.score < low + 20 || low === 280))
      .length / gs.length;
  const max = Math.max(
    ...bins.flatMap((n) => [freq(a, n), b.length ? freq(b, n) : 0]),
  );
  return (
    <article>
      <h2>Score distribution</h2>
      <p>Share of games in each 20-pin interval</p>
      <div className="bins">
        {bins.map((n) => (
          <div
            key={n}
            title={
              n +
              "–" +
              (n === 280 ? 300 : n + 19) +
              " · " +
              pct(freq(a, n) * 100) +
              (b.length ? " vs " + pct(freq(b, n) * 100) : "")
            }
          >
            {[a, b].map(
              (gs, i) =>
                gs.length > 0 && (
                  <i
                    key={i}
                    style={{
                      height: (100 * freq(gs, n)) / max + "%",
                      background: colors[i],
                      opacity: n + 19 < cut && n !== 280 ? 0.4 : 1,
                    }}
                  />
                ),
            )}
            <small>{n % 60 === 0 ? n : ""}</small>
          </div>
        ))}
      </div>
      <label>
        Threshold · {cut}+{" "}
        <input
          type="range"
          min="0"
          max="300"
          value={cut}
          onChange={(e) => {
            set(+e.target.value);
          }}
        />
      </label>
      {[a, b].map(
        (gs, i) =>
          gs.length > 0 && (
            <p key={i}>
              <span
                className="series-key"
                style={{ background: colors[i] }}
                aria-hidden="true"
              />
              {i ? rival : gs[0].name} ·{" "}
              {pct((100 * gs.filter((g) => g.score >= cut).length) / gs.length)}{" "}
              at threshold or higher ·{" "}
              {pct(
                (100 *
                  gs.filter((g) => Math.abs(g.score - averages[i]) <= 10).length) /
                  gs.length,
              )}{" "}
              within 10 of average · Low {Math.min(...gs.map((g) => g.score))} ·
              σ {fmt(sd(gs))}
            </p>
          ),
      )}
    </article>
  );
}
export function Slots({ a }: Data) {
  return (
    <article>
      <h2>Across the night</h2>
      <p>Original game positions · Scratch pins</p>
      {[1, 2, 3].map((n) => {
        const gs = a.filter((g) => g.slot === n),
          fs = frameStats(gs.flatMap((g) => g.frames));
        return (
          <div key={n} className="slot">
            <div className="line">
              <strong>Game {n}</strong>
              <span>
                {gs.length} games · {fmt(avg(gs))} avg
              </span>
            </div>
            <div className="track">
              <i style={{ width: (avg(gs) || 0) / 3 + "%" }} />
              {gs.map((g) => (
                <b
                  key={key(g)}
                  style={{ left: g.score / 3 + "%" }}
                  title={label(g)}
                />
              ))}
            </div>
            <small>
              σ {fmt(sd(gs))} · Strikes {pct(fs.strike)} · Clean {pct(fs.clean)}{" "}
              · {fs.n} frames
            </small>
          </div>
        );
      })}
    </article>
  );
}
export function Heat({ gs, title }: { gs: Game[]; title: string }) {
  const [game, set] = useState("");
  const selected = gs.filter((g) => !game || key(g) === game),
    fs = selected.flatMap((g) => g.frames);
  const [frame, show] = useState(1);
  const detailStats=frameStats(fs.filter(f=>f.number===frame));
  return (
    <article className="wide">
      <div className="line">
        <h2>{title} · Frame map</h2>
        <select
          aria-label={title + " frame filter"}
          value={game}
          onChange={(e) => {
            set(e.target.value);
            show(1);
          }}
        >
          <option value="">All detailed games</option>
          {gs
            .filter((g) => g.frames.length)
            .map((g) => (
              <option key={key(g)} value={key(g)}>
                {label(g)}
              </option>
            ))}
        </select>
      </div>
      <p>
        First rack only, including frame 10 · Select a frame for counts ·
        Stronger shading is better
      </p>
      <div className="matrix">
        <span>Frame</span>
        {Array.from({ length: 10 }, (_, i) => (
          <strong key={i}>{i + 1}</strong>
        ))}
        {(["strike", "spare", "open"] as const).map((m) => (
          <div className="contents" key={m}>
            <span>{m === "spare" ? "Convert %" : m + " %"}</span>
            {Array.from({ length: 10 }, (_, i) => {
              const f = frameStats(fs.filter((x) => x.number === i + 1)),
                v = f[m],
                detail =
                  "Frame " +
                  (i + 1) +
                  " · " +
                  m +
                  " " +
                  pct(v) +
                  " · " +
                  (m === "spare" ? f.tries + " attempts" : f.n + " frames");
              return (
                <button
                  key={i}
                  aria-label={detail} aria-pressed={frame===i+1}
                  title={detail}
                  style={{
                    background: Number.isFinite(v)
                      ? `color-mix(in srgb, var(--lab-primary) ${(m === "open" ? 100 - v : v) * 0.32}%, var(--bb-surface))`
                      : undefined,
                  }}
                  onClick={() => {
                    show(i+1);
                  }}
                >
                  {Number.isFinite(v) ? Math.round(v) : "—"}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="mt-3" aria-live="polite">
        <strong>Frame {frame} · {detailStats.n} first racks</strong>
        {detailStats.n>0&&<>
          <div className="frame-counts" aria-hidden="true">
            {[detailStats.strikes,detailStats.converted,detailStats.opens].map((count,i)=>
              <span key={i} style={{flex:count,background:["var(--lab-primary)","var(--lab-secondary)","var(--lab-third)"][i]}}/>)}
          </div>
          <p>{detailStats.strikes} strikes · {detailStats.converted} spares · {detailStats.opens} opens</p>
          <strong>Spare conversion</strong> {detailStats.tries?detailStats.converted+" of "+detailStats.tries+" opportunities · "+pct(detailStats.spare):"No opportunities"}
        </>}
      </div>
    </article>
  );
}
export function Radar({ a, b, rival }: Data) {
  const names = [
    "Strike",
    "Spare",
    "Single pin",
    "First ball",
    "Clean",
    "Consistency",
  ];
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
  const ring = (values: number[]) =>
    values.map((v, i) => xy(i, v).join(",")).join(" ");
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
          <polygon
            key={v}
            points={ring(names.map(() => v))}
            fill="none"
            stroke="var(--bb-line)"
          />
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
                      <circle
                        key={i}
                        cx={xy(i, v)[0]}
                        cy={xy(i, v)[1]}
                        r="4"
                        fill={colors[j]}
                      />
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
              <span
                className="series-key"
                style={{ background: colors[j] }}
                aria-hidden="true"
              />
              {j ? rival : gs[0].name} ·{" "}
              {metrics(gs)
                .map(
                  (v, i) => names[i] + " " + (i === 3 ? fmt(v / 10) : pct(v)),
                )
                .join(" · ")}
            </p>
          ),
      )}
      <small>
        First ball out of 10 · Consistency = 100 × (1 − σ / average), floored at
        zero · Missing axes stay blank.
      </small>
    </article>
  );
}
export function Duel({ a, b, rival }: Data) {
  const dates = unique(a.map((g) => g.date)).filter((d) =>
    b.some((g) => g.date === d),
  );
  function stats(gs: Game[]) {
    return [
      avg(gs),
      Math.max(...gs.map((g) => g.score)),
      Math.max(...series(gs)),
      sd(gs),
      avg(gs.filter((g) => dates.includes(g.date))),
      sum(gs.map((g) => g.score)),
    ];
  }
  const l = stats(a),
    r = stats(b);
  return (
    <article>
      <h2>Head to head</h2>
      <p>
        {a[0].name} vs {rival} · {dates.length} shared dates
      </p>
      {[
        "Average",
        "High game",
        "High series",
        "Spread σ",
        "Shared avg",
        "Pinfall",
      ].map((m, i) => {
        const w = (v: number) =>
          Number.isFinite(v)
            ? (100 * v) / Math.max(1, ...[l[i], r[i]].filter(Number.isFinite)) +
              "%"
            : "0%";
        return (
          <div key={m} className="duel">
            <strong>{fmt(l[i])}</strong>
            <div className="track">
              <i style={{ width: w(l[i]), marginLeft: "auto" }} />
            </div>
            {m}
            <div className="track">
              <i style={{ width: w(r[i]), background: colors[1] }} />
            </div>
            <strong>{fmt(r[i])}</strong>
          </div>
        );
      })}
      <small>
        Series require three games. Shared averages use games on matching dates.
      </small>
      <details>
        <summary>Same-night averages</summary>
        {dates.map((d) => (
          <p key={d}>
            {d} · {fmt(avg(a.filter((g) => g.date === d)))} vs{" "}
            {fmt(avg(b.filter((g) => g.date === d)))}
          </p>
        ))}
      </details>
    </article>
  );
}
