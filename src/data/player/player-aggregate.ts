import { inheritDataExpiry } from "../utils/cache";
/*
 * Player cross-league aggregation © 2026
 */

import { type MetricCounts } from "./metric-counts";
import type { LeaguePlayerStats } from "../league/league-team-details";
import type { TeamPlayerGameScore } from "../league/league-matchup";
import { PlayerStats } from "./player-stats";
import { PlayerInfo } from "./player-info";
import type { Moment } from "moment";
import { scanAllRosters,appearanceKey } from "./roster-scan";
import { statsFromSeries,ratingSummary,richFromStats,buildSeasonStats,calendarStats } from "./player-summaries";
export {richFromStats} from "./player-summaries";

export interface PlayerLeagueAppearance {
    season: string;
    leagueId: string;
    leagueName: string;
    teamId: string;
    teamName: string;
    teamNumber: number;
    status: string;
    stats?: LeaguePlayerStats;
}
export interface PlayerSeasonStats {
    frameGames: number;
    season: string;
    leagues: number;
    games: number;
    average: number;
    pinfall: number;
    highGame: number;
    highSeries: number;
    games200: number;
    cleanGames: number;
    hungCount: number;
    turkeyCount: number;
}
export interface PlayerSliceStats {
    season?: string;
    leagueId?: string;
    leagueName?: string;
    teamId?: string;
    lastBowled?: number;
    calendarStats?: Record<string, PlayerStats>;
    stats: PlayerStats;
}
export interface PlayerPerformanceSession {
    season?: string;
    date: string;
    week?: number;
    teamName?: string;
    games?: TeamPlayerGameScore[];
    leagueId: string;
    leagueName: string;
    stats: PlayerStats;
}
export interface AggregatedPlayerData {
    performanceSessions?: PlayerPerformanceSession[];
    warnings?: string[];
    player: PlayerInfo;
    appearances: PlayerLeagueAppearance[];
    careerStats: PlayerStats;
    seasonStats: PlayerSeasonStats[];
    seasonSlicesFull: PlayerSliceStats[];
    appearanceSlicesFull: PlayerSliceStats[];
}
export interface PlayerListSeasonSlice {
    metrics?: MetricCounts;
    season: string;
    average: number | null;
    games: number;
    pinfall: number;
    highGame: number;
    highSeries: number;
    games200: number;
    games300: number;
    series600: number;
    series800: number;
    cleanGames: number;
    hungCount: number;
    turkeyCount: number;
    firstBall: number | null;
    strikePct: number | null;
    sparePct: number | null;
    singlePinPct: number | null;
    openPct: number | null;
    splitPct: number | null;
    strikeToSparePct: number | null;
    singlePinPickup: number | null;
    lowGame: number | null;
    lowSeries: number | null;
    seriesCount: number;
    ratingDelta?: number | null;
    ratingGameCount?: number;
}
export interface PlayerAppearanceSlice extends PlayerListSeasonSlice {
    calendarSlices?: PlayerAppearanceSlice[];
    leagueId: string;
    leagueName: string;
    teamId: string;
    teamName: string;
}
export interface PlayerListEntry {
    id: string;
    name: string;
    average: number | null;
    games: number;
    pinfall: number;
    highGame: number;
    highSeries: number;
    games200: number;
    seasonSlices: PlayerListSeasonSlice[];
    calendarSlices: PlayerListSeasonSlice[];
    appearanceSlices: PlayerAppearanceSlice[];
    ratingDelta?: number | null;
    ratingGameCount?: number;
    weekAverages?: number[];
    weekSeries?: number[];
    lastBowled?: Moment;
}
export const PLAYER_DETAIL_CACHE_CATEGORY = "player-detail-v5-performance-sessions";
export const PLAYER_INDEX_CACHE_CATEGORY = "player-index-v11-verified-series";

export async function buildFullPlayerList(): Promise<PlayerListEntry[]> {
    const scan = await scanAllRosters();
    const entries: PlayerListEntry[] = [];
    for (const [id, info] of scan.playerMap.entries()) {
        const series = scan.seriesByPlayer.get(id) ?? [],
            stats = statsFromSeries(series),
            ratingSamples = scan.ratingSamplesByPlayer.get(id) ?? [],
            bySeason = scan.seriesByPlayerSeason.get(id),
            seasonSlices: PlayerListSeasonSlice[] = [];
        if (bySeason) {
            for (const [season, seasonSeries] of bySeason.entries())
                seasonSlices.push({
                    season,
                    ...richFromStats(statsFromSeries(seasonSeries)),
                    ...ratingSummary(ratingSamples.filter((sample) => sample.season === season))
                });
            seasonSlices.sort((a, b) => b.season.localeCompare(a.season));
        }
        const appearanceSlices: PlayerAppearanceSlice[] = [];
        const leagueSeries = scan.seriesByPlayerLeague.get(id);
        for (const ap of scan.appearancesByPlayer.get(id) ?? []) {
            const key = appearanceKey(ap.season, ap.leagueId, ap.teamId),
                leagueGames = leagueSeries?.get(key) ?? [],
                appearanceRatingSamples = ratingSamples.filter((sample) => sample.leagueKey === key),
                computed = leagueGames.length > 0 ? richFromStats(statsFromSeries(leagueGames)) : null,
                st = ap.stats,
                games = computed?.games ?? st?.gameStats.count ?? 0;
            const appearance: PlayerAppearanceSlice = {
                metrics: computed?.metrics,
                season: ap.season,
                leagueId: ap.leagueId,
                leagueName: ap.leagueName,
                teamId: ap.teamId,
                teamName: ap.teamName,
                average: computed?.average ?? (games > 0 && st ? st.gameStats.average : null),
                games,
                pinfall: computed?.pinfall ?? st?.pinfall ?? 0,
                highGame: computed?.highGame ?? st?.gameStats.max ?? 0,
                highSeries: computed?.highSeries ?? st?.seriesStats.max ?? 0,
                games200: computed?.games200 ?? st?.games200 ?? 0,
                games300: computed?.games300 ?? 0,
                series600: computed?.series600 ?? 0,
                series800: computed?.series800 ?? 0,
                cleanGames: computed?.cleanGames ?? 0,
                hungCount: computed?.hungCount ?? 0,
                turkeyCount: computed?.turkeyCount ?? 0,
                firstBall: computed?.firstBall ?? null,
                strikePct: computed?.strikePct ?? null,
                sparePct: computed?.sparePct ?? null,
                singlePinPct: computed?.singlePinPct ?? null,
                openPct: computed?.openPct ?? null,
                splitPct: computed?.splitPct ?? null,
                strikeToSparePct: computed?.strikeToSparePct ?? null,
                singlePinPickup: computed?.singlePinPickup ?? null,
                lowGame: computed?.lowGame ?? null,
                lowSeries: computed?.lowSeries ?? null,
                seriesCount: computed?.seriesCount ?? 0,
                ...ratingSummary(appearanceRatingSamples)
            };
            appearance.calendarSlices = Object.entries(calendarStats(leagueGames, scan.dates)).map(
                ([year, calendarYearStats]) => ({
                    ...appearance,
                    season: year,
                    ...richFromStats(calendarYearStats),
                    ...ratingSummary(appearanceRatingSamples.filter((sample) => sample.year === year))
                })
            );
            appearanceSlices.push(appearance);
        }
        entries.push({
            id,
            name: info.name,
            average: stats.gameStats.count > 0 ? stats.gameStats.average : null,
            games: stats.gameStats.count,
            pinfall: stats.pinfall,
            highGame: stats.gameStats.max,
            highSeries: stats.seriesStats.max,
            games200: stats.games200,
            seasonSlices,
            appearanceSlices,
            calendarSlices: Object.entries(calendarStats(series, scan.dates)).map(([season, calendarYearStats]) => ({
                season,
                ...richFromStats(calendarYearStats),
                ...ratingSummary(ratingSamples.filter((sample) => sample.year === season))
            })),
            ...ratingSummary(ratingSamples),
            weekAverages: scan.weekAveragesByPlayer.get(id),
            weekSeries: scan.weekSeriesByPlayer.get(id),
            lastBowled: info.lastBowled
        });
    }
    entries.sort((a, b) => {
        if (b.games !== a.games) return b.games - a.games;
        if (a.average == null && b.average == null) return a.name.localeCompare(b.name);
        if (a.average == null) return 1;
        if (b.average == null) return -1;
        if (b.average !== a.average) return b.average - a.average;
        return a.name.localeCompare(b.name);
    });
    return inheritDataExpiry(Object.assign(entries, {warnings: scan.warnings}), [scan]);
}
export async function aggregatePlayerData(playerId: string): Promise<AggregatedPlayerData> {
    const scan = await scanAllRosters(),
        info = scan.playerMap.get(playerId);
    if (!info) throw new Error(`Player not found: ${playerId}`);
    const player = new PlayerInfo();
    player.id = playerId;
    player.name = info.name;
    player.lastBowled = info.lastBowled;
    const appearances = scan.appearancesByPlayer.get(playerId) ?? [],
        careerStats = statsFromSeries(scan.seriesByPlayer.get(playerId) ?? []),
        statsBySeason = new Map([...(scan.seriesByPlayerSeason.get(playerId) ?? [])].map(([season, series]) => [season, statsFromSeries(series)])),
        seasonStats = buildSeasonStats(statsBySeason);
    for (const row of seasonStats)
        row.leagues = new Set(appearances.filter((a) => a.season === row.season).map((a) => a.leagueId)).size;
    const seasonSlicesFull: PlayerSliceStats[] = [],
        bySeason = statsBySeason;
    if (bySeason) {
        for (const [season, stats] of bySeason.entries())
            seasonSlicesFull.push({season, stats});
        seasonSlicesFull.sort((a, b) => (b.season ?? "").localeCompare(a.season ?? ""));
    }
    const performanceSessions: PlayerPerformanceSession[] = [];
    const appearanceSlicesFull: PlayerSliceStats[] = [],
        byLeague = scan.seriesByPlayerLeague.get(playerId);
    for (const ap of appearances) {
        const key = appearanceKey(ap.season, ap.leagueId, ap.teamId),
            series = byLeague?.get(key) ?? [];
        for (const games of series) {
            const date = scan.dates.get(games);
            if (date && Number.isFinite(Date.parse(date))) performanceSessions.push({
                season: ap.season, date: date.slice(0, 10), leagueId: ap.leagueId, leagueName: ap.leagueName,
                teamName: ap.teamName, week: scan.weeks.get(games), games, stats: statsFromSeries([games]),
            });
        }
        appearanceSlicesFull.push({
            season: ap.season,
            leagueId: ap.leagueId,
            leagueName: ap.leagueName,
            teamId: ap.teamId,
            lastBowled: Math.max(0, ...series.map((games) => Date.parse(scan.dates.get(games) ?? "") || 0)),
            calendarStats: calendarStats(series, scan.dates),
            stats: series.length > 0 ? statsFromSeries(series) : (ap.stats ?? new PlayerStats())
        });
    }
    return inheritDataExpiry({
        warnings: scan.warnings,
        player,
        appearances,
        careerStats,
        seasonStats,
        seasonSlicesFull,
        appearanceSlicesFull,
        performanceSessions
    }, [scan]);
}
