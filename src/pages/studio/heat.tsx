import { useState } from "react";
import { type Game, pct, frameStats, key, label } from "./model";

export function Heat({ gs, title }: { gs: Game[]; title: string }) {
  const [game, set] = useState("");
  const selected = gs.filter((g) => !game || key(g) === game),
    fs = selected.flatMap((g) => g.frames);
  const [frame, show] = useState(1);
  const detailStats = frameStats(fs.filter((f) => f.number === frame));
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
      <p>First rack only, including frame 10 · Select a frame for counts · Stronger shading is better</p>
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
                  aria-label={detail}
                  aria-pressed={frame === i + 1}
                  title={detail}
                  style={{
                    background: Number.isFinite(v)
                      ? `color-mix(in srgb, var(--lab-primary) ${(m === "open" ? 100 - v : v) * 0.32}%, var(--bb-surface))`
                      : undefined,
                  }}
                  onClick={() => {
                    show(i + 1);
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
        <strong>
          Frame {frame} · {detailStats.n} first racks
        </strong>
        {detailStats.n > 0 && (
          <>
            <div className="frame-counts" aria-hidden="true">
              {[detailStats.strikes, detailStats.converted, detailStats.opens].map((count, i) => (
                <span
                  key={i}
                  style={{
                    flex: count,
                    background: ["var(--lab-primary)", "var(--lab-secondary)", "var(--lab-third)"][i],
                  }}
                />
              ))}
            </div>
            <p>
              {detailStats.strikes} strikes · {detailStats.converted} spares · {detailStats.opens} opens
            </p>
            <strong>Spare conversion</strong>{" "}
            {detailStats.tries
              ? detailStats.converted +
                " of " +
                detailStats.tries +
                " opportunities · " +
                pct(detailStats.spare)
              : "No opportunities"}
          </>
        )}
      </div>
    </article>
  );
}
