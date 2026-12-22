import type { PlayerListEntry } from "../../../data/player/player-aggregate";
import { apiStats } from "../../../data/player/api-player-data";
export const numberFormat = Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
export type ApiSort =
  | "average"
  | "games"
  | "pinfall"
  | "highGame"
  | "highSeries"
  | "handicap"
  | "highHandicapGame"
  | "highHandicapSeries"
  | "latestSeries"
  | "latestAverage"
  | "averageSeries"
  | "seriesCount"
  | "known200Games"
  | "known600Series"
  | "known700Series";
export function teamName(p: PlayerListEntry) {
  return p.appearanceSlices[0]?.teamName ?? "—";
}
export function apiLeaderboardValue(player: PlayerListEntry, stat: ApiSort): number | null {
  if (stat === "latestAverage" && apiStats(player)?.latestSeries == null) return null;
  if (
    (stat.startsWith("known") || stat === "seriesCount" || stat === "averageSeries") &&
    apiStats(player)?.verifiedGames !== player.games
  )
    return null;
  switch (stat) {
    case "average":
    case "games":
    case "pinfall":
      return player[stat];
    case "highGame":
    case "highSeries":
      return player[stat] || null;
    case "highHandicapGame":
    case "highHandicapSeries":
      return apiStats(player)?.[stat] || null;
    default:
      return apiStats(player)?.[stat] ?? null;
  }
}
