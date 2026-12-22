import {competitionRanks, descendingScore} from "../../data/player/ranking";
import { useState, useEffect } from "react";
import { type Game, type Deck, pct, unique, avg, sum } from "./model";
import type {SeasonRoster} from "../../data/player/api-player-history";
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
}: {
  frames: Deck[];
  pin: number;
  select: (i: number) => void;
  conversion?: boolean;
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
                aria-pressed={i === pin}
                onClick={() => {
                  select(i);
                }}
                style={{
                  background: Number.isFinite(rate)
                    ? `color-mix(in srgb, var(--lab-primary) ${rate * 32}%, var(--bb-surface))`
                    : undefined,
                }}
              >
                {i}
                <small>
                  {Number.isFinite(rate) ? Math.round(rate * 100) + "%" : "—"}
                </small>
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
export function Race({ games, id, roster }: { games: Game[]; id: string; roster?: SeasonRoster }) {
  const [playback, setPlayback] = useState(false);
  const sheet = roster?.roster.length && !playback ? roster : undefined;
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
  const rows = (sheet ? sheet.roster.map(p => ({
    id: p.id ?? p.team + ":" + p.name, name: p.name, count: p.games,
    value: metric === "Pinfall" ? p.pins : p.pins / p.games,
  })) : Array.from(groups, ([player, gs]) => {
    return {
      id: player,
      name: gs[0]?.name,
      value: metric === "Pinfall" ? sum(gs.map((g) => g.score)) : avg(gs),
      count: gs.length,
    };
  }))
    .filter((p) => p.count)
    .sort(descendingScore);
  const ranks = competitionRanks(rows, p => p.value);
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
      {roster && roster.roster.length > 0 && <div className="tools">
        <button aria-pressed={!playback} onClick={() => { setPlayback(false); }}>Sheet rankings</button>
        <button aria-pressed={playback} onClick={() => { setPlayback(true); }}>Archive playback</button>
      </div>}
      {sheet ? <p>{sheet.date} · {rows.length} rostered bowlers with at least one game.
        Substitutes excluded. {metric === "Average" && "Ranked by pins divided by games."}
        {!rows.some(row => row.id === id) && " Selected bowler is outside this roster."}</p> : <>
        <p>{dates[step]} · Night {step + 1} / {dates.length} · {rows.length} recorded players.
          Only recorded games count. Missing games can change these ranks.</p>
        <Transport step={step} set={set} end={dates.length - 1} />
      </>}
      <p>Top ten plus the selected bowler. Individual scratch results.</p>
      <p aria-live="polite">
        {sheet ? "Sheet" : "Recorded games"} · {rows[0].name} leads ·{" "}
        {metric === "Pinfall"
          ? rows[0].value + " pins"
          : rows[0].value.toFixed(1) + " average"}
      </p>
      <div className="race" style={{ height: Math.min(rows.length, 11) * 46 }}>
        {rows.map((p, i) => {
          if (i >= 10 && p.id !== id) return null;
          const rank = ranks[i];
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
                    background:
                      p.id === id
                        ? "var(--lab-secondary)"
                        : "var(--lab-primary)",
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
