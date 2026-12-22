import {seasonRosterFetcher, type SeasonRoster} from "./api-player-history";
import {sandbaggerHistoryFetcher} from "../league/sandbagger";
import {normalizePlayerName, beerSheetFetcher, apiPlayerId, type BeerPlayer as ApiPlayer, type BeerTeam as ApiTeam, type BeerLeagueData as ApiLeagueData} from "../league/beer-sheet";
import type {PlayerAppearanceSlice, PlayerListEntry, PlayerListSeasonSlice} from "./player-aggregate";

export type SheetScore = number | "Absent" | "Vacant" | "Adjusted" | null;

export interface ApiDerivedStats {
    handicap: number;
    highHandicapGame: number;
    highHandicapSeries: number;
    latestGames: number[];
    latestSlots?: SheetScore[];
    sheet?: {teamNumber: number | null; league: ApiLeagueData["league"]; generatedAt: string | null};
    latestTotal: number | null;
    latestSeries: number | null;
    latestHandicapSeries: number | null;
    latestAverage: number | null;
    latestHighGame: number | null;
    latestLowGame: number | null;
    verifiedGames: number;
    seriesCount: number;
    averageSeries: number | null;
    known200Games: number;
    known600Series: number;
    known700Series: number;
    known800Series: number;
}

export type ApiPlayerListEntry = PlayerListEntry & {apiStats: ApiDerivedStats};
export function apiStats(player: PlayerListEntry): ApiDerivedStats | undefined { return (player as Partial<ApiPlayerListEntry>).apiStats; }

function seasonLabel(data: ApiLeagueData): string { return data.league?.season?.trim() || data.league?.date?.slice(-4) || String(new Date().getFullYear()); }
function calendarYear(data: ApiLeagueData): string { const match = data.league?.date?.match(/(\d{4})$/); return match?.[1] ?? String(new Date().getFullYear()); }

// Prefixes carry team credits. Keep their slots for display, but never treat
// the number following a prefix as a scratch score the player bowled.
export function sheetScores(player: ApiPlayer): SheetScore[] {
    // Some substitute rows contain a lone placeholder or a trailing subtotal and handicap.
    const rawScores = player.weekScoresRaw ?? [];
    if (rawScores.length === 1 && rawScores[0] === "0" && player.weekTotal == null) return [];
    const values = player.weekScores ?? [];
    const hasTotals = values.length === 4 && values[0] != null && values[1] != null && values[0] + values[1] === values[2];
    if (values.length === 3 && values[2] != null && values[2] > 300 && values[1] === player.pins) return [];
    return (hasTotals ? values.slice(0,2) : values).map((score, index) => {
        const raw = player.weekScoresRaw?.[index]?.trim();
        if (raw && /^a/i.test(raw)) return "Absent";
        if (raw && /^v/i.test(raw)) return "Vacant";
        if (raw && !/^\d+$/.test(raw)) return "Adjusted";
        return score != null && Number.isInteger(score) && score >= 0 && score <= 300 ? score : null;
    });
}

// Count only unambiguous same-roster matches, once per week. An official
// season high can establish a minimum even when its date is missing.
export function observedResults(player: ApiPlayer, team: number | null, history: ApiLeagueData[]) {
    const name = normalizePlayerName(player.name);
    const nights: number[][] = [];
    const weeks = new Set<number>();
    for (const sheet of history) {
        const week = sheet.league?.week;
        if (!week || weeks.has(week)) continue;
        const roster = team == null ? sheet.substitutes : sheet.teams.find(t => t.number === team)?.players;
        const matches = roster?.filter(p => normalizePlayerName(p.name) === name);
        if (!name || matches?.length !== 1) continue;
        weeks.add(week);
        const slots = sheetScores(matches[0]);
        if (slots.length > 3) continue;
        const games = slots.filter((g): g is number => typeof g === "number");
        if (games.length) nights.push(games);
    }
    const scores = nights.flat();
    const pins = scores.reduce((a,b) => a+b, 0);
    if (scores.length > player.games || pins > player.pins || (scores.length === player.games && pins !== player.pins)) {
        return {scores: [], series: []};
    }
    return {scores, series: nights.filter(g => g.length === 3).map(g => g.reduce((a,b) => a+b, 0))};
}

function derived(player: ApiPlayer, team: number | null, history: ApiLeagueData[], nights?: number[][]): ApiDerivedStats {
    const latestSlots = sheetScores(player);
    const latestGames = latestSlots.filter((score): score is number => typeof score === "number");
    const latestTotal = latestGames.length ? latestGames.reduce((sum, score) => sum + score, 0) : null;
    const {scores, series} = nights?.length ? {
        scores: nights.flat(),
        series: nights.filter(g => g.length === 3).map(g => g.reduce((a,b) => a+b, 0)),
    } : observedResults(player, team, history);
    return {
        handicap: player.handicap ?? 0,
        highHandicapGame: player.highHandicapGame ?? 0,
        highHandicapSeries: player.highHandicapSeries ?? 0,
        latestGames,
        latestSlots,
        latestTotal,
        latestSeries: latestGames.length === 3 ? latestTotal : null,
        latestHandicapSeries: latestGames.length === 3 && latestSlots.length === latestGames.length ? player.weekHandicapTotal ?? null : null,
        latestAverage: latestTotal != null ? latestTotal / latestGames.length : null,
        latestHighGame: latestGames.length > 0 ? Math.max(...latestGames) : null,
        latestLowGame: latestGames.length > 0 ? Math.min(...latestGames) : null,
        verifiedGames: scores.length,
        seriesCount: series.length,
        averageSeries: series.length ? series.reduce((a,b) => a+b, 0) / series.length : null,
        known200Games: Math.max(scores.filter(v => v >= 200).length, player.highGame >= 200 ? 1 : 0),
        known600Series: Math.max(series.filter(v => v >= 600).length, player.highSeries >= 600 ? 1 : 0),
        known700Series: Math.max(series.filter(v => v >= 700).length, player.highSeries >= 700 ? 1 : 0),
        known800Series: Math.max(series.filter(v => v >= 800).length, player.highSeries >= 800 ? 1 : 0),
    };
}

function slice(player: ApiPlayer, season: string, d: ApiDerivedStats): PlayerListSeasonSlice {
    return {season, average:player.games>0?player.average:null, games:player.games, pinfall:player.pins, highGame:player.highGame, highSeries:player.highSeries, games200:d.known200Games, games300:player.highGame===300?1:0, series600:d.known600Series, series800:d.known800Series, cleanGames:0, hungCount:0, turkeyCount:0, firstBall:null, strikePct:null, sparePct:null, singlePinPct:null, openPct:null, splitPct:null, strikeToSparePct:null, singlePinPickup:null, lowGame:null, lowSeries:null, seriesCount:d.seriesCount, ratingDelta:null, ratingGameCount:0};
}

function entry(player: ApiPlayer, team: ApiTeam | null, data: ApiLeagueData, index: number, history: ApiLeagueData[], roster?: SeasonRoster): ApiPlayerListEntry {
    const verified = roster?.date === data.league?.date ? roster?.roster.find(row =>
        row.team === team?.number && row.name === player.name && row.games === player.games && row.pins === player.pins) : undefined;
    const season=seasonLabel(data), year=calendarYear(data), leagueId="beer-league-api", teamId=team?`beer-team-${team.number}`:"beer-subs", teamName=team?.name??"Substitutes", d=derived(player,team?.number??null,history,verified?.nights), seasonSlice=slice(player,season,d), calendarSlice={...seasonSlice,season:year};
    d.sheet = {teamNumber: team?.number ?? null, league: data.league, generatedAt: data.generatedAt};
    const appearance:PlayerAppearanceSlice={...seasonSlice,season,leagueId,leagueName:data.league?.name??"Beer League",teamId,teamName,calendarSlices:[{...calendarSlice,season:year,leagueId,leagueName:data.league?.name??"Beer League",teamId,teamName}]};
    return {id:apiPlayerId(team?.number??null,player.name,index,team?.players ?? data.substitutes),name:player.name,average:player.games>0?player.average:null,games:player.games,pinfall:player.pins,highGame:player.highGame,highSeries:player.highSeries,games200:d.known200Games,seasonSlices:[seasonSlice],calendarSlices:[calendarSlice],appearanceSlices:[appearance],ratingDelta:null,ratingGameCount:0,weekAverages:d.latestAverage!=null?[d.latestAverage]:undefined,weekSeries:d.latestSeries!=null?[d.latestSeries]:undefined,apiStats:d};
}

export async function apiPlayerListFetcher(): Promise<PlayerListEntry[]> {
    const [data, roster] = await Promise.all([beerSheetFetcher(), seasonRosterFetcher().catch(() => undefined)]);
    const history = [data, ...await sandbaggerHistoryFetcher(data).catch(() => [])];
    // Missing archive weeks remain visible in the coverage count.
    const rows:ApiPlayerListEntry[]=[]; for(const team of data.teams)team.players.forEach((player,index)=>rows.push(entry(player,team,data,index,history,roster))); (data.substitutes??[]).forEach((player,index)=>rows.push(entry(player,null,data,index,history))); return rows;
}
