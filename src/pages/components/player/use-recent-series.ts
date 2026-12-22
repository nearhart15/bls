import {useMemo} from "react";
import {type BeerLeagueData, beerSheetFetcher, normalizePlayerName} from "../../../data/league/beer-sheet";
import {sandbaggerHistoryFetcher} from "../../../data/league/sandbagger";
import {apiStats, sheetScores, type SheetScore} from "../../../data/player/api-player-data";
import type {PlayerListEntry} from "../../../data/player/player-aggregate";
import {normalizeResultsDate} from "../../../data/utils/source-freshness";
import {useCachedFetcher} from "../cache/data-loader";
import {API_PLAYER_HISTORY_INDEX_CACHE_CATEGORY, API_PLAYER_HISTORY_CACHE_CATEGORY,
    apiPlayerHistoryIndexFetcher, apiHistoricalPlayerFetcher, findHistoricalPlayer,
    type ApiHistoricalPlayerPoint} from "../../../data/player/api-player-history";
import {sheetSeasonKey} from "../../../data/player/api-player-timeframe";
import {useDesign} from "../theme";

interface RecentSeries {date: string; week: number; scores: number[]}

function playedSeries(league: BeerLeagueData["league"], scores: SheetScore[]): RecentSeries[] {
    const date = normalizeResultsDate(league?.date);
    if (!date || !league?.week || scores.length !== 3 || !scores.every(score => typeof score === "number")) return [];
    return [{date, week: league.week, scores}];
}

export function recentSeries(player: PlayerListEntry, history: BeerLeagueData[],all=false): RecentSeries[] {
    const stats = apiStats(player);
    const sheet = stats?.sheet;
    if (!sheet?.league?.week) return [];
    const current = playedSeries(sheet.league, stats?.latestSlots ?? []);
    const name = normalizePlayerName(player.name);
    const past = history.flatMap(item => {
        if (item.league?.season !== sheet.league?.season || (item.league?.week ?? 0) >= (sheet.league?.week ?? 0)) return [];
        const rows = sheet.teamNumber == null ? item.substitutes : item.teams.find(team => team.number === sheet.teamNumber)?.players;
        const matches = rows?.filter(row => normalizePlayerName(row.name) === name);
        return matches?.length === 1 ? playedSeries(item.league, sheetScores(matches[0])) : [];
    });
    return [...current, ...past.sort((a, b) => b.week - a.week)].slice(0, all?undefined:3);
}

export function mergeRecordedNights(rows: RecentSeries[], points: ApiHistoricalPlayerPoint[], league: BeerLeagueData["league"]) {
    const season = sheetSeasonKey(league);
    const latest = normalizeResultsDate(league?.date);
    const nights = new Map(rows.map(row => [row.date, row]));
    for (const point of points) {
        if (point.seasonKey !== season || !latest || point.date >= latest || point.weekScores?.length !== 3) continue;
        nights.set(point.date, {date:point.date, week:point.week, scores:point.weekScores});
    }
    return [...nights.values()].sort((a,b) => b.date.localeCompare(a.date));
}

export function useRecentSeries(player: PlayerListEntry | undefined, all=false) {
    const design = useDesign();
    const sheet = player && design !== undefined ? apiStats(player)?.sheet : undefined;
    const key = sheet?.league?.week && sheet.league.season
        ? [sheet.league.season, sheet.league.week, sheet.generatedAt].join(":") : undefined;
    // Share the compact, same-season archive with the full-league leaderboard.
    // A missing archive never blocks the current sheet.
    const {data} = useCachedFetcher<BeerLeagueData[]>(
        async () => key ? sandbaggerHistoryFetcher(await beerSheetFetcher()) : [],
        key ? "beer-sandbagger-history-v1" : "inactive-recent-series",
        key,
    );
    const index = useCachedFetcher(apiPlayerHistoryIndexFetcher, API_PLAYER_HISTORY_INDEX_CACHE_CATEGORY,
        undefined, Boolean(sheet));
    const file = player && index.data ? findHistoricalPlayer(index.data, player.name,
        player.appearanceSlices[0]?.teamName)?.historyFile : undefined;
    const archive = useCachedFetcher(async () => ({player: await apiHistoricalPlayerFetcher(file!)}),
        API_PLAYER_HISTORY_CACHE_CATEGORY, file, Boolean(file));
    return useMemo(() => {
        if (!player || !sheet) return [];
        const rows = recentSeries(player, data ?? [], true);
        return mergeRecordedNights(rows, archive.data?.player?.history ?? [], sheet.league).slice(0, all ? undefined : 3);
    }, [player, sheet, data, all, archive.data]);
}
