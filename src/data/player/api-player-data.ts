import {beerSheetFetcher, apiPlayerId, type BeerPlayer as ApiPlayer, type BeerTeam as ApiTeam, type BeerLeagueData as ApiLeagueData} from "../league/beer-sheet";
import type {PlayerAppearanceSlice, PlayerListEntry, PlayerListSeasonSlice} from "./player-aggregate";

export type SheetScore = number | "Absent" | "Vacant" | "Adjusted" | null;

export interface ApiDerivedStats {
    handicap: number;
    highHandicapGame: number;
    highHandicapSeries: number;
    latestGames: number[];
    latestSlots?: SheetScore[];
    sheet?: {teamNumber: number | null; league: ApiLeagueData["league"]; generatedAt: string | null};
    latestSeries: number | null;
    latestHandicapSeries: number | null;
    latestAverage: number | null;
    latestHighGame: number | null;
    latestLowGame: number | null;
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
    return (player.weekScores ?? []).map((score, index) => {
        const raw = player.weekScoresRaw?.[index]?.trim();
        if (raw && /^a/i.test(raw)) return "Absent";
        if (raw && /^v/i.test(raw)) return "Vacant";
        if (raw && !/^\d+$/.test(raw)) return "Adjusted";
        return score != null && Number.isInteger(score) && score >= 0 && score <= 300 ? score : null;
    });
}

function derived(player: ApiPlayer): ApiDerivedStats {
    const latestSlots = sheetScores(player);
    const latestGames = latestSlots.filter((score): score is number => typeof score === "number");
    const latestSeries = latestGames.length ? latestGames.reduce((sum, score) => sum + score, 0) : null;
    const completeSeries = Math.floor(player.games / 3);
    return {
        handicap: player.handicap ?? 0,
        highHandicapGame: player.highHandicapGame ?? 0,
        highHandicapSeries: player.highHandicapSeries ?? 0,
        latestGames,
        latestSlots,
        latestSeries,
        latestHandicapSeries: latestGames.length > 0 && latestSlots.length === latestGames.length ? player.weekHandicapTotal ?? null : null,
        latestAverage: latestSeries != null ? latestSeries / latestGames.length : null,
        latestHighGame: latestGames.length > 0 ? Math.max(...latestGames) : null,
        latestLowGame: latestGames.length > 0 ? Math.min(...latestGames) : null,
        seriesCount: completeSeries,
        averageSeries: completeSeries > 0 && player.games % 3 === 0 ? player.pins / completeSeries : (player.average > 0 ? player.average * 3 : null),
        // The league sheet only exposes the latest individual games plus season highs. These are guaranteed minimums, never invented season totals.
        known200Games: Math.max(latestGames.filter((score) => score >= 200).length, player.highGame >= 200 ? 1 : 0),
        known600Series: Math.max(latestSeries != null && latestSeries >= 600 ? 1 : 0, player.highSeries >= 600 ? 1 : 0),
        known700Series: Math.max(latestSeries != null && latestSeries >= 700 ? 1 : 0, player.highSeries >= 700 ? 1 : 0),
        known800Series: Math.max(latestSeries != null && latestSeries >= 800 ? 1 : 0, player.highSeries >= 800 ? 1 : 0),
    };
}

function slice(player: ApiPlayer, season: string, d: ApiDerivedStats): PlayerListSeasonSlice {
    return {season, average:player.games>0?player.average:null, games:player.games, pinfall:player.pins, highGame:player.highGame, highSeries:player.highSeries, games200:d.known200Games, games300:player.highGame===300?1:0, series600:d.known600Series, series800:d.known800Series, cleanGames:0, hungCount:0, turkeyCount:0, firstBall:null, strikePct:null, sparePct:null, singlePinPct:null, openPct:null, splitPct:null, strikeToSparePct:null, singlePinPickup:null, lowGame:null, lowSeries:null, seriesCount:d.seriesCount, ratingDelta:null, ratingGameCount:0};
}

function entry(player: ApiPlayer, team: ApiTeam | null, data: ApiLeagueData, index: number): ApiPlayerListEntry {
    const season=seasonLabel(data), year=calendarYear(data), leagueId="beer-league-api", teamId=team?`beer-team-${team.number}`:"beer-subs", teamName=team?.name??"Substitutes", d=derived(player), seasonSlice=slice(player,season,d), calendarSlice={...seasonSlice,season:year};
    d.sheet = {teamNumber: team?.number ?? null, league: data.league, generatedAt: data.generatedAt};
    const appearance:PlayerAppearanceSlice={...seasonSlice,season,leagueId,leagueName:data.league?.name??"Beer League",teamId,teamName,calendarSlices:[{...calendarSlice,season:year,leagueId,leagueName:data.league?.name??"Beer League",teamId,teamName}]};
    return {id:apiPlayerId(team?.number??null,player.name,index,team?.players ?? data.substitutes),name:player.name,average:player.games>0?player.average:null,games:player.games,pinfall:player.pins,highGame:player.highGame,highSeries:player.highSeries,games200:d.known200Games,seasonSlices:[seasonSlice],calendarSlices:[calendarSlice],appearanceSlices:[appearance],ratingDelta:null,ratingGameCount:0,weekAverages:d.latestAverage!=null?[d.latestAverage]:undefined,weekSeries:d.latestSeries!=null?[d.latestSeries]:undefined,apiStats:d};
}

export async function apiPlayerListFetcher(): Promise<PlayerListEntry[]> {
    const data = await beerSheetFetcher();
    const rows:ApiPlayerListEntry[]=[]; for(const team of data.teams)team.players.forEach((player,index)=>rows.push(entry(player,team,data,index))); (data.substitutes??[]).forEach((player,index)=>rows.push(entry(player,null,data,index))); return rows;
}
