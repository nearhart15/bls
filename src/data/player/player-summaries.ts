import { statsValues } from "./stat-projection";
/*
 * Player cross-league aggregation © 2026
 */

import { metricCounts } from "./metric-counts";
import type { TeamPlayerGameScore } from "../league/league-matchup";
import { PlayerStats } from "./player-stats";
import { calculatePlayerStats } from "./player-stats-calculator";
import type { PlayerSeasonStats } from "./player-aggregate";
import { getOrCreate,type RatingSample } from "./roster-scan";

export function statsFromSeries(allSeries: TeamPlayerGameScore[][]): PlayerStats {
    const stats = new PlayerStats();
    if (allSeries.length > 0) calculatePlayerStats(allSeries, stats);
    return stats;
}
export function ratingSummary(samples: RatingSample[]) {
    let total = 0,
        count = 0;
    for (const sample of samples) {
        if (!Number.isFinite(sample.delta)) continue;
        total += sample.delta;
        count++;
    }
    return {ratingDelta: count > 0 ? total / count : null, ratingGameCount: count};
}
export function richFromStats(stats: PlayerStats) {
    return {metrics: metricCounts(stats), ...statsValues(stats)};
}
export function buildSeasonStats(seriesBySeason: Map<string, PlayerStats>): PlayerSeasonStats[] {
    const rows: PlayerSeasonStats[] = [];
    for (const [season, stats] of seriesBySeason.entries()) {
        rows.push({
            season,
            leagues: 0,
            frameGames: stats.firstBallCount / 10,
            games: stats.gameStats.count,
            average: stats.gameStats.average,
            pinfall: stats.pinfall,
            highGame: stats.gameStats.max,
            highSeries: stats.seriesStats.max,
            games200: stats.games200,
            cleanGames: stats.cleanGames,
            hungCount: stats.hungCount,
            turkeyCount: stats.turkeyCount
        });
    }
    rows.sort((a, b) => b.season.localeCompare(a.season));
    return rows;
}
export function calendarStats(
    series: TeamPlayerGameScore[][],
    dates: Map<TeamPlayerGameScore[], string>
): Record<string, PlayerStats> {
    const groups = new Map<string, TeamPlayerGameScore[][]>();
    for (const games of series) {
        const year = dates.get(games)?.slice(0, 4);
        if (!year) continue;
        getOrCreate(groups, year, () => []).push(games);
    }
    return Object.fromEntries([...groups].map(([year, games]) => [year, statsFromSeries(games)]));
}
