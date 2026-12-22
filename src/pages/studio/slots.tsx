import { avg, sd, fmt, pct, frameStats, key, label } from "./model";

import { type Data } from "./chart-data";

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
                <b key={key(g)} style={{ left: g.score / 3 + "%" }} title={label(g)} />
              ))}
            </div>
            <small>
              σ {fmt(sd(gs))} · Strikes {pct(fs.strike)} · Clean {pct(fs.clean)} · {fs.n} frames
            </small>
          </div>
        );
      })}
    </article>
  );
}
