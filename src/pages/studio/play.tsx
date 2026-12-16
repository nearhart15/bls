import { useState, useEffect } from "react";
import {
  type Game,
  type Deck,
  progress,
  key,
  label,
  pct,
  unique,
  avg,
  sum,
} from "./model";
import type { Data } from "./charts";

function Transport({
  step,
  set,
  end,
}: {
  step: number;
  set: (n: number) => void;
  end: number;
}) {
  const [playing, play] = useState(false),
    [speed, change] = useState(1);
  useEffect(() => {
    if (!playing) return;
    if (step >= end) return;
    const timer = setTimeout(() => {
      set(step + 1);
      if (step + 1 >= end) play(false);
    }, 1200 / speed);
    return () => {
      clearTimeout(timer);
    };
  }, [playing, speed, step, end, set]);
  return (
    <div className="transport">
      <button
        className="accent"
        onClick={() => {
          if (step >= end) set(0);
          play(!playing);
        }}
        disabled={!end}
      >
        {playing ? "Pause" : step >= end ? "Restart" : "Play"}
      </button>
      <input
        type="range"
        aria-label="Playback position"
        min={0}
        max={end}
        value={step}
        onChange={(e) => {
          play(false);
          set(+e.target.value);
        }}
      />
      <select
        aria-label="Playback speed"
        value={speed}
        onChange={(e) => {
          change(+e.target.value);
        }}
      >
        {[0.5, 1, 2, 4].map((v) => (
          <option key={v} value={v}>
            {v}×
          </option>
        ))}
      </select>
    </div>
  );
}
function DeckView({
  frames,
  pin,
  select,
  conversion = false,
  live = false,
}: {
  frames: Deck[];
  pin?: number;
  select?: (i: number) => void;
  conversion?: boolean;
  live?: boolean;
}) {
  return (
    <div className="deck">
      {[[7, 8, 9, 10], [4, 5, 6], [2, 3], [1]].map((row) => (
        <div key={row[0]}>
          {row.map((i) => {
            const left = frames.filter((f) => f.standing.some((p) => p === i)),
              hit = left.filter((f) => f.converted.some((p) => p === i));
            const rate = conversion
              ? hit.length / left.length
              : left.length / frames.length;
            return (
              <button
                key={i}
                disabled={!select}
                aria-pressed={i === pin}
                onClick={() => {
                  select?.(i);
                }}
                style={{
                  background: live
                    ? hit.length
                      ? "#43dabc"
                      : left.length
                        ? "#ffb764"
                        : "#344456"
                    : Number.isFinite(rate)
                      ? "hsl(" +
                        (conversion ? 164 : 35) +
                        " 70% " +
                        (18 + rate * 40) +
                        "%)"
                      : undefined,
                }}
              >
                {i}
                {!live && (
                  <small>
                    {Number.isFinite(rate) ? Math.round(rate * 100) + "%" : "—"}
                  </small>
                )}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
const sample: Deck[] = [
  { rolls: ["9", "/"], standing: [10], converted: [10] },
  { rolls: ["7S", "2"], standing: [4, 7, 10], converted: [4, 7] },
  { rolls: ["X"], standing: [], converted: [] },
  { rolls: ["9", "-"], standing: [10], converted: [] },
  { rolls: ["8", "/"], standing: [2, 5], converted: [2, 5] },
  { rolls: ["8S", "1"], standing: [7, 10], converted: [7] },
];
export function Leaves({ a, b, rival }: Data) {
  const [pin, pick] = useState(10),
    [conversion, mode] = useState(false),
    [demo, show] = useState(false);
  const frames = a.flatMap((g) => g.decks ?? []),
    other = b.flatMap((g) => g.decks ?? []);
  return (
    <article className="wide">
      <div className="line">
        <h2>Pin leaves</h2>
        <div className="tools">
          <button
            aria-pressed={!conversion}
            onClick={() => {
              mode(false);
            }}
          >
            Left standing
          </button>
          <button
            aria-pressed={conversion}
            onClick={() => {
              mode(true);
            }}
          >
            Picked up
          </button>
        </div>
      </div>
      {!frames.length && (
        <p>
          No published pin positions for this selection. A score alone cannot
          identify a pin.{" "}
          <button
            onClick={() => {
              show(!demo);
            }}
          >
            {demo ? "Hide example" : "Try example deck"}
          </button>
        </p>
      )}
      <div className="grid">
        {[demo ? sample : frames, other].map((fs, i) => {
          if (!fs.length) return null;
          const left = fs.filter((f) => f.standing.some((n) => n === pin)),
            hit = left.filter((f) => f.converted.some((n) => n === pin));
          const groups = unique(left.map((f) => f.standing.join("–")))
            .map((s) => ({
              s,
              n: left.filter((f) => f.standing.join("–") === s).length,
            }))
            .sort((x, y) => y.n - x.n);
          return (
            <section key={i}>
              <h3>
                {i
                  ? rival
                  : demo
                    ? "Example only · simulated leaves"
                    : a[0].name}
              </h3>
              <DeckView
                frames={fs}
                pin={pin}
                select={pick}
                conversion={conversion}
              />
              <strong>
                Pin {pin} · Left {left.length} of {fs.length} times · Picked up{" "}
                {hit.length} ({pct((100 * hit.length) / left.length)})
              </strong>
              <p>
                Splits with this pin ·{" "}
                {left.filter((f) => f.rolls[0].endsWith("S")).length}
              </p>
              {groups.slice(0, 5).map((g) => (
                <p key={g.s}>
                  Leave {g.s} · {g.n}×
                </p>
              ))}
            </section>
          );
        })}
      </div>
    </article>
  );
}
function GameCard({ g, step }: { g: Game; step: number }) {
  if (!g.frames.length)
    return (
      <article>
        <h3>
          {g.name} · {label(g)}
        </h3>
        <p>Score only · No recorded frames to replay.</p>
      </article>
    );
  const { total, max, settled } = progress(g.frames, step),
    frame = g.frames[step - 1];
  const current = g.decks?.[step - 1];
  let run = 0;
  for (const f of g.frames.slice(0, step))
    for (const ball of f.ballScores) run = ball[1] === "X" ? run + 1 : 0;
  return (
    <article>
      <h3>
        {g.name} · {g.date} · Game {g.slot}
      </h3>
      <div className="line">
        <strong className="big">
          {settled ? total : "—"} <small>through {settled}</small>
        </strong>
        <span>
          Max possible <b>{max}</b>
        </span>
      </div>
      <div className="frames">
        {g.frames.map((f, i) => (
          <div key={i} className={i === step - 1 ? "now" : ""}>
            <small>{i + 1}</small>
            <b>
              {i < step
                ? f.ballScores
                    .map(([n, m]) => (m === "S" ? n + "S" : (m ?? n)))
                    .join(" ")
                : "·"}
            </b>
            <strong>{i < settled ? f.cumulativeScore : ""}</strong>
          </div>
        ))}
      </div>
      <p>
        {run > 1
          ? run + " strikes in a row"
          : frame?.ballScores[0][1] === "S" && frame.ballScores[1]?.[1] === "/"
            ? "Split converted"
            : step === 10
              ? "Final score"
              : settled < step
                ? "Waiting for bonus rolls"
                : "Frame " + step}
      </p>
      {current ? (
        <>
          <DeckView key={step} frames={[current]} live />
          <small>
            Amber · standing after two balls. Mint · picked up. Gray · down on
            first ball.
          </small>
        </>
      ) : (
        <small>Pin positions unavailable</small>
      )}
    </article>
  );
}
export function Replay({
  a,
  b,
  initial,
}: {
  a: Game[];
  b: Game[];
  initial: string;
}) {
  const [first, select] = useState(initial),
    [second, compare] = useState(""),
    [step, set] = useState(0);
  const g = a.find((x) => key(x) === first) ?? a[a.length - 1],
    options = [
      ...a,
      ...b.filter((x) => !a.some((p) => key(p) === key(x))),
    ].filter((x) => key(x) !== key(g)),
    other = options.find((x) => key(x) === second);
  return (
    <>
      <article className="wide">
        <div className="line">
          <h2>Game replay</h2>
          <strong>Frame {step} / 10</strong>
        </div>
        <div className="tools">
          <select
            aria-label="Replay game"
            value={key(g)}
            onChange={(e) => {
              select(e.target.value);
              set(0);
              compare("");
            }}
          >
            {a.map((x) => (
              <option key={key(x)} value={key(x)}>
                {label(x)}
              </option>
            ))}
          </select>
          <select
            aria-label="Second game"
            value={second}
            onChange={(e) => {
              compare(e.target.value);
              set(0);
            }}
          >
            <option value="">Add a second game</option>
            {options.map((x) => (
              <option key={key(x)} value={key(x)}>
                {x.name} · {label(x)}
              </option>
            ))}
          </select>
        </div>
        {(g.frames.length > 0 || !!other?.frames.length) && (
          <Transport key={first + second} step={step} set={set} end={10} />
        )}
      </article>
      <div className={other ? "grid wide" : "wide"}>
        <GameCard g={g} step={step} />
        {other && <GameCard g={other} step={step} />}
      </div>
    </>
  );
}
export function Race({ games, id }: { games: Game[]; id: string }) {
  const [step, set] = useState(0),
    [metric, choose] = useState("Pinfall");
  const dates = unique(games.map((g) => g.date));
  const groups = new Map<string, Game[]>();
  for (const g of games) {
    if (g.date > dates[step]) break;
    const group = groups.get(g.id);
    if (group) group.push(g);
    else groups.set(g.id, [g]);
  }
  const rows = Array.from(groups, ([player, gs]) => {
    return {
      id: player,
      name: gs[0]?.name,
      value: metric === "Pinfall" ? sum(gs.map((g) => g.score)) : avg(gs),
      count: gs.length,
    };
  })
    .filter((p) => p.count)
    .sort((x, y) => y.value - x.value || x.name.localeCompare(y.name));
  const high = rows[0]?.value || 1;
  return (
    <article className="wide">
      <div className="line">
        <h2>Season race</h2>
        <select
          aria-label="Race ranking"
          value={metric}
          onChange={(e) => {
            choose(e.target.value);
          }}
        >
          <option>Pinfall</option>
          <option>Average</option>
        </select>
      </div>
      <p>
        {dates[step]} · Night {step + 1} / {dates.length} · {rows.length}{" "}
        recorded players · Cumulative scratch results, all game counts eligible.
        Top ten plus the selected bowler. Official team standings use different
        rules.
      </p>
      <Transport step={step} set={set} end={dates.length - 1} />
      <p aria-live="polite">
        {rows[0].name} leads ·{" "}
        {metric === "Pinfall"
          ? rows[0].value + " pins"
          : rows[0].value.toFixed(1) + " average"}
      </p>
      <div className="race" style={{ height: Math.min(rows.length, 11) * 46 }}>
        {rows.map((p, i) => {
          if (i >= 10 && p.id !== id) return null;
          const rank = rows.findIndex((r) => r.value === p.value) + 1;
          return (
            <div
              key={p.id}
              style={{
                transform: "translateY(" + Math.min(10, i) * 46 + "px)",
              }}
            >
              <span title={p.name}>
                #{rank} {p.name}
              </span>
              <div className="track">
                <i
                  style={{
                    width: (100 * p.value) / high + "%",
                    background: p.id === id ? "#ffb764" : "#43dabc",
                  }}
                />
              </div>
              <b>{metric === "Pinfall" ? p.value : p.value.toFixed(1)}</b>
              <small>{p.count} G</small>
            </div>
          );
        })}
      </div>
    </article>
  );
}
