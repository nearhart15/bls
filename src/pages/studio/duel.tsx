import {PairBars} from "../components/comparison/comparison-ui"
import { type Game, avg, sd, fmt, series, sum, unique } from "./model";

import { type Data } from "./chart-data";

export function Duel({ a, b, rival }: Data) {
  const dates = unique(a.map((g) => g.date)).filter((d) => b.some((g) => g.date === d));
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
      {["Average", "High game", "High series", "Spread σ", "Shared avg", "Pinfall"].map((m, i) => {
        return (
 <div key={m} className="py-2">
 <div className="d-flex justify-content-between"><strong>A {fmt(l[i])}</strong>{m} · pins<strong>B {fmt(r[i])}</strong></div>
 <PairBars a={l[i]} b={r[i]} lower={i===3}/>
          </div>
        );
      })}
      <small>Series require three games. Shared averages use games on matching dates.</small>
      <details>
        <summary>Same-night averages</summary>
        {dates.map((d) => (
          <p key={d}>
            {d} · {fmt(avg(a.filter((g) => g.date === d)))} vs {fmt(avg(b.filter((g) => g.date === d)))}
          </p>
        ))}
      </details>
    </article>
  );
}
