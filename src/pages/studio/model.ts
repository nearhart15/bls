import type { Frame } from "../../data/league/league-matchup";
import { playedGame } from "../../data/league/played-game";
import {
  aggregatePlayerData,
  buildFullPlayerList,
} from "../../data/player/player-aggregate";
import {
  apiHistoricalLeagueFetcher,
  apiPlayerHistoryIndexFetcher,
} from "../../data/player/api-player-history";
import {
  publishedPinfall,
  type PinfallEntry,
} from "../../data/pinfall/pinfall-data";
import {
  buildFrames,
  accumulateFrameScores,
} from "../../data/league/frame-scoring";

export type Deck = PinfallEntry["games"][number]["frames"][number];
export interface Game {
  id: string;
  name: string;
  date: string;
  season: string;
  league: string;
  slot: number;
  score: number;
  frames: Frame[];
  decks?: Deck[];
}
export const key = (g: Game) => [g.id, g.league, g.date, g.slot].join("|");
export const label = (g: Game) => g.date + " · G" + g.slot + " · " + g.score;
export const unique = (values: string[]) => Array.from(new Set(values));
export const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
export const mean = (ns: number[]) => sum(ns) / ns.length;
export const avg = (gs: Game[]) => mean(gs.map((g) => g.score));
export function sd(gs: Game[]) {
  const a = avg(gs);
  return Math.sqrt(mean(gs.map((g) => (g.score - a) ** 2)));
}
export const fmt = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : "—");
export const pct = (v: number) => (Number.isFinite(v) ? fmt(v) + "%" : "—");
export function series(gs: Game[]) {
  const sets = new Map<string, Game[]>();
  for (const g of gs) {
    const k = [g.id, g.date, g.league].join("|");
    sets.set(k, [...(sets.get(k) ?? []), g]);
  }
  return Array.from(sets.values())
    .filter((row) => row.length === 3)
    .map((row) => sum(row.map((g) => g.score)));
}
/** Keep the most recent games for each competitor without changing playback order. */
export function lastTenPerBowler(games: Game[]) {
  const counts = new Map<string, number>();
  return games.slice().reverse().filter(game => {
    const count = counts.get(game.id) ?? 0;
    counts.set(game.id, count + 1);
    return count < 10;
  }).reverse();
}

export function filterGames(
  gs: Game[],
  range: string,
  season: string,
  from: string,
  to: string,
) {
  if (range === "Season") return gs.filter((g) => g.league === season);
  if (range === "Custom")
    return gs.filter((g) => (!from || g.date >= from) && (!to || g.date <= to));
  if (range === "Last 10 games") return gs.slice(-10);
  if (range === "Last 5 weeks") {
    const last = gs[gs.length - 1];
    return last
      ? gs.filter(
          (g) => Date.parse(last.date) - Date.parse(g.date) < 35 * 86400000,
        )
      : [];
  }
  return gs;
}
export function frameStats(fs: Frame[]) {
  const tries = fs.filter((f) => f.ballScores[0][0] < 10),
    singles = tries.filter((f) => f.ballScores[0][0] === 9);
  const spares = (a: Frame[]) =>
    a.filter((f) => f.ballScores[1]?.[1] === "/").length;
  const opens = tries.length - spares(tries);
  return {
    strikes: fs.length-tries.length,
    converted: spares(tries),
    opens,
    strike: (100 * (fs.length - tries.length)) / fs.length,
    spare: (100 * spares(tries)) / tries.length,
    single: (100 * spares(singles)) / singles.length,
    first: mean(fs.map((f) => f.ballScores[0][0])),
    open: (100 * opens) / fs.length,
    clean: (100 * (fs.length - opens)) / fs.length,
    tries: tries.length,
    n: fs.length,
  };
}
async function archive() {
  const [index, data] = await Promise.all([
    apiPlayerHistoryIndexFetcher(),
    apiHistoricalLeagueFetcher(),
  ]);
  const names = new Map(
    index.players.map((p) => [p.playerKey || p.normalizedName, p.name]),
  );
  return data.weeks.flatMap((w) => {
    const season = index.seasons.find(
      (s) => s.firstDate <= w.date && s.lastDate >= w.date,
    );
    return w.bowlers.flatMap((p) =>
      p.weekScores.map(
        (score, i): Game => ({
          id: p.playerKey,
          name: names.get(p.playerKey) ?? p.playerKey,
          date: w.date,
          season: season?.label ?? w.date.slice(0, 4),
          league: season?.key ?? w.date.slice(0, 4),
          slot: p.slots?.[i] ?? i + 1,
          score,
          frames: [],
        }),
      ),
    );
  });
}
async function binbin() {
  const players = await buildFullPlayerList();
  const rows = await Promise.all(
    players.map(async (p) => {
      const detail = await aggregatePlayerData(p.id);
      return (detail.performanceSessions ?? []).flatMap((s) =>
        (s.games ?? []).flatMap((g, i): Game[] =>
          playedGame(g)
            ? [
                {
                  id: p.id,
                  name: p.name,
                  date: s.date,
                  season:
                    s.leagueName + " · " + (s.season ?? s.date.slice(0, 4)),
                  league: s.leagueId,
                  slot: i + 1,
                  score: g.scratchScore,
                  frames: g.frames.length === 10 ? g.frames : [],
                },
              ]
            : [],
        ),
      );
    }),
  );
  const games = rows.flat();
  const pins = await publishedPinfall().catch(() => null);
  for (const e of pins?.entries ?? [])
    e.games.forEach((game, i) => {
      const existing = games.find(
        (g) =>
          g.id === e.playerId &&
          g.date === e.date &&
          g.league === e.leagueId &&
          g.slot === i + 1,
      );
      const frames = buildFrames(
        game.frames.map((f) => f.rolls.map((b) => (b === "10" ? "X" : b))),
      );
      const score = accumulateFrameScores(frames);
      if (existing) {
        if (existing.score === score) {
          existing.decks = game.frames;
          existing.frames = frames;
        }
      } else
        games.push({
          id: e.playerId,
          name: e.playerName,
          date: e.date,
          league: e.leagueId,
          season: e.leagueId,
          slot: i + 1,
          score,
          frames,
          decks: game.frames,
        });
    });
  return { games, pinError: !pins };
}
export async function loadGames(source: string) {
  const result =
    source === "archive"
      ? { games: await archive(), pinError: false }
      : await binbin();
  result.games.sort((a, b) => a.date.localeCompare(b.date) || a.slot - b.slot);
  return result;
}
