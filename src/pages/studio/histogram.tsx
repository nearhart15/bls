import { useState } from "react";
import { type Game, avg, sd, fmt, pct } from "./model";

import { type Data, colors } from "./chart-data";

export function Histogram({ a, b, rival }: Data) {
  const [cut, set] = useState(200);
  const averages = [avg(a), avg(b)];
  const bins = Array.from({ length: 15 }, (_, i) => i * 20);
  const freq = (gs: Game[], low: number) =>
    gs.filter((g) => g.score >= low && (g.score < low + 20 || low === 280)).length / gs.length;
  const max = Math.max(...bins.flatMap((n) => [freq(a, n), b.length ? freq(b, n) : 0]));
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
              <span className="series-key" style={{ background: colors[i] }} aria-hidden="true" />
              {i ? rival : gs[0].name} · {pct((100 * gs.filter((g) => g.score >= cut).length) / gs.length)} at
              threshold or higher ·{" "}
              {pct((100 * gs.filter((g) => Math.abs(g.score - averages[i]) <= 10).length) / gs.length)} within
              10 of average · Low {Math.min(...gs.map((g) => g.score))} · σ {fmt(sd(gs))}
            </p>
          ),
      )}
    </article>
  );
}
