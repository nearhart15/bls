import {playedGame} from "../league/played-game";
import {inheritDataExpiry} from "../utils/cache";
import {leagueEntries} from "../league/league-entries";
import {sharedLoad} from "../utils/shared-load";
import {statsValues} from "./stat-projection";
/*
 * Player cross-league aggregation © 2026
 */

import {metricCounts, type MetricCounts} from "./metric-counts";
import {leagueDetailsFetcher, leagueInfoListFetcher} from "../league/league-api";
import type {LeaguePlayerStats} from "../league/league-team-details";
import type {TeamPlayerGameScore} from "../league/league-matchup";
import {PlayerStats} from "./player-stats";
import {calculatePlayerStats} from "./player-stats-calculator";
import {playerListFetcher} from "./player-api";
import {PlayerInfo} from "./player-info";
import type {Moment} from "moment";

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
export const PLAYER_INDEX_CACHE_CATEGORY = "player-index-v10-verified-series";
interface RatingSample {
    season: string;
    year: string;
    leagueKey: string;
    delta: number;
}
interface RosterScanResult {
    warnings: string[];
    dates: Map<TeamPlayerGameScore[], string>;
    weeks: Map<TeamPlayerGameScore[], number>;
    playerMap: Map<string, {name: string; lastBowled?: Moment}>;
    seriesByPlayerSeason: Map<string, Map<string, TeamPlayerGameScore[][]>>;
    seriesByPlayer: Map<string, TeamPlayerGameScore[][]>;
    seriesByPlayerLeague: Map<string, Map<string, TeamPlayerGameScore[][]>>;
    appearancesByPlayer: Map<string, PlayerLeagueAppearance[]>;
    ratingSamplesByPlayer: Map<string, RatingSample[]>;
    weekSeriesByPlayer: Map<string, number[]>;
    weekAveragesByPlayer: Map<string, number[]>;
}

function getOrCreate<K, V>(map: Map<K, V>, key: K, create: () => NoInfer<V>): V {
    const existing = map.get(key);
    if (existing !== undefined) return existing;
    const value = create();
    map.set(key, value);
    return value;
}

// A player can appear on more than one team in the same league and season.
function appearanceKey(season: string, leagueId: string, teamId: string): string {
    return JSON.stringify([season, leagueId, teamId]);
}

function scanAllRosters(): Promise<RosterScanResult> {
    return sharedLoad("roster-scan", "all", loadAllRosters);
}

async function loadAllRosters(): Promise<RosterScanResult> {
    const [players, leagues] = await Promise.all([playerListFetcher(), leagueInfoListFetcher()]);
    const dependencies: object[] = [players, leagues];
    const dates = new Map<TeamPlayerGameScore[], string>();
    const weeks = new Map<TeamPlayerGameScore[], number>();
    const failures: string[] = [];
    let loadedLeagues = 0;
    const seen = new Set<string>();
    const playerMap = new Map<string, {name: string; lastBowled?: Moment}>();
    for (const p of players.players) playerMap.set(p.id, {name: p.name ?? p.id, lastBowled: p.lastBowled});
    const seriesByPlayerSeason = new Map<string, Map<string, TeamPlayerGameScore[][]>>(),
        seriesByPlayer = new Map<string, TeamPlayerGameScore[][]>(),
        appearancesByPlayer = new Map<string, PlayerLeagueAppearance[]>(),
        ratingSamplesByPlayer = new Map<string, RatingSample[]>(),
        weekSeriesByPlayer = new Map<string, number[]>(),
        weekAveragesByPlayer = new Map<string, number[]>(),
        seriesByPlayerLeague = new Map<string, Map<string, TeamPlayerGameScore[][]>>();
    const addSeries = (
        playerId: string,
        season: string,
        leagueId: string,
        teamId: string,
        date: string,
        games: TeamPlayerGameScore[],
        week: number
    ) => {
        const recordKey = JSON.stringify([playerId, season, leagueId, teamId, date, week]);
        if (seen.has(recordKey)) throw new Error("Duplicate player matchup: " + recordKey);
        seen.add(recordKey);
        dates.set(games, date);
        weeks.set(games, week);
        getOrCreate(seriesByPlayer, playerId, () => []).push(games);
        const bySeason = getOrCreate(seriesByPlayerSeason, playerId, () => new Map());
        getOrCreate(bySeason, season, () => []).push(games);
        const byLeague = getOrCreate(seriesByPlayerLeague, playerId, () => new Map());
        getOrCreate(byLeague, appearanceKey(season, leagueId, teamId), () => []).push(games);
    };
    for (const {season, league, leagueId, dataLoc} of leagueEntries(leagues)) {
        const seasonLabel = season.season ?? "";
            try {
                const details = await leagueDetailsFetcher(dataLoc, leagueId);
                dependencies.push(details);
                failures.push(...(details.warnings ?? []));
                loadedLeagues++;
                for (const team of details.teams) {
                    for (const rosterPlayer of team.roster) {
                        const playerId = rosterPlayer.id;
                        if (!playerId) continue;
                        const info = getOrCreate(playerMap, playerId, () => ({
                            name: rosterPlayer.name ?? playerId
                        }));
                        if (rosterPlayer.name && (!info.name || info.name === playerId)) {
                            info.name = rosterPlayer.name;
                        }
                        const appearance: PlayerLeagueAppearance = {
                            season: seasonLabel,
                            leagueId: leagueId,
                            leagueName: league.name ?? leagueId,
                            teamId: team.id ?? "",
                            teamName: team.name ?? "",
                            teamNumber: team.number,
                            status: rosterPlayer.status ?? "REGULAR",
                            stats: rosterPlayer.playerStats
                        };
                        getOrCreate(appearancesByPlayer, playerId, () => []).push(appearance);
                        const weekSeries: number[] = [],
                            weekAvgs: number[] = [];
                        for (const matchup of team.matchups) {
                            const ps = matchup.scores?.playerScores.find((s) => s.player === playerId);
                            if (ps?.games.some(playedGame)) {
                                const date = matchup.bowlDate ?? matchup.scheduledDate;
                                if (!date?.isValid()) throw new Error("Scored matchup has no valid date");
                                const teamId = team.id ?? "";
                                addSeries(
                                    playerId,
                                    seasonLabel,
                                    leagueId,
                                    teamId,
                                    date.format("YYYY-MM-DD"),
                                    ps.games,
                                    matchup.week
                                );
                                if (!info.lastBowled || date.isAfter(info.lastBowled)) info.lastBowled = date;
                                if (ps.series?.scratchScore) weekSeries.push(ps.series.scratchScore);
                                if (ps.series?.average) weekAvgs.push(ps.series.average);
                                const enteringAverage = ps.hdcpSettingDay ? 0 : ps.enteringAverage;
                                const fallbackAverage = rosterPlayer.playerStats?.gameStats.average ?? 0;
                                const basis = enteringAverage > 0 ? enteringAverage : fallbackAverage;
                                if (basis > 0) {
                                    const samples = ratingSamplesByPlayer.get(playerId) ?? [];
                                    const leagueKey = appearanceKey(seasonLabel, leagueId, teamId);
                                    for (const game of ps.games) {
                                        if (!playedGame(game)) continue;
                                        samples.push({
                                            season: seasonLabel,
                                            year: date.format("YYYY"),
                                            leagueKey,
                                            delta: game.scratchScore - basis
                                        });
                                    }
                                    ratingSamplesByPlayer.set(playerId, samples);
                                }
                            }
                        }
                        if (weekSeries.length > 0) {
                            weekSeriesByPlayer.set(playerId, [
                                ...(weekSeriesByPlayer.get(playerId) ?? []),
                                ...weekSeries
                            ]);
                            weekAveragesByPlayer.set(playerId, [
                                ...(weekAveragesByPlayer.get(playerId) ?? []),
                                ...weekAvgs
                            ]);
                        }
                    }
                }
            } catch (err) {
                failures.push(`${leagueId}: ${err instanceof Error ? err.message : String(err)}`);
            }
    }
    if (failures.length && loadedLeagues === 0)
        throw new Error(
            "Statistics are unavailable because some leagues could not be loaded. Retry after correcting: " +
                failures.join("; ")
        );
    return inheritDataExpiry({
        warnings: failures,
        dates,
        weeks,
        playerMap,
        seriesByPlayerSeason,
        seriesByPlayer,
        seriesByPlayerLeague,
        appearancesByPlayer,
        ratingSamplesByPlayer,
        weekSeriesByPlayer,
        weekAveragesByPlayer
    }, dependencies);
}
function statsFromSeries(allSeries: TeamPlayerGameScore[][]): PlayerStats {
    const stats = new PlayerStats();
    if (allSeries.length > 0) calculatePlayerStats(allSeries, stats);
    return stats;
}
function ratingSummary(samples: RatingSample[]) {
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
function buildSeasonStats(seriesBySeason: Map<string, PlayerStats>): PlayerSeasonStats[] {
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
function calendarStats(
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
