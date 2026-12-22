import { playedGame } from "../league/played-game";
import { inheritDataExpiry } from "../utils/cache";
import { leagueEntries } from "../league/league-entries";
import { sharedLoad } from "../utils/shared-load";
/*
 * Player cross-league aggregation © 2026
 */

import { leagueDetailsFetcher,leagueInfoListFetcher } from "../league/league-api";
import type { TeamPlayerGameScore } from "../league/league-matchup";
import { playerListFetcher } from "./player-api";
import type { Moment } from "moment";
import type { PlayerLeagueAppearance } from "./player-aggregate";

export interface RatingSample {
    season: string;
    year: string;
    leagueKey: string;
    delta: number;
}
export interface RosterScanResult {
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

export function getOrCreate<K, V>(map: Map<K, V>, key: K, create: () => NoInfer<V>): V {
    const existing = map.get(key);
    if (existing !== undefined) return existing;
    const value = create();
    map.set(key, value);
    return value;
}

// A player can appear on more than one team in the same league and season.
export function appearanceKey(season: string, leagueId: string, teamId: string): string {
    return JSON.stringify([season, leagueId, teamId]);
}

export function scanAllRosters(): Promise<RosterScanResult> {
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
