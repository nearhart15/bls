import {normalizePlayerName, type BeerLeagueData, type BeerPlayer} from "./beer-sheet";
import {fetchJson} from "../utils/fetch-json";

import {latestSnapshots, type Snapshot} from "./sheet-period";
import {sharedLoad} from "../utils/shared-load";
export interface SandbaggerPlayer extends BeerPlayer { teamName: string; apiPlayerId: string; framePlayer?: {id: string} }
export interface SandbaggerRow<T extends SandbaggerPlayer> {
    player: T;
    firstAverage: number | null;
    laterAverage: number | null;
    difference: number | null;
    reason: string | null;
}

export function latestSandbaggerSnapshots(snapshots: Snapshot[], season: string, beforeWeek: number): Snapshot[] {
    return latestSnapshots(snapshots).filter(s => s.season === season && s.week < beforeWeek)
        .sort((a,b) => a.week - b.week);
}

export async function sandbaggerHistoryFetcher(current: BeerLeagueData): Promise<BeerLeagueData[]> {
    const season = current.league?.season;
    const week = current.league?.week;
    if (!season || week == null) return [];
    return sharedLoad("sheet-history", JSON.stringify([season, current.league?.name, week, current.generatedAt]),
        () => loadHistory(season, week, current.league?.name));
}

async function loadHistory(season: string, week: number, name?: string): Promise<BeerLeagueData[]> {
    const sameLeague = (sheet: BeerLeagueData) => !name || !sheet.league?.name || sheet.league.name === name;
    const dataBase = (import.meta.env.BASE_URL || "/") + "data/";
    if (!import.meta.env.DEV) {
        const compact = await fetchJson(dataBase + "beer-sandbagger-history.json") as unknown as {sheets: BeerLeagueData[]};
        if (!Array.isArray(compact.sheets)) throw new Error("Invalid sandbagger history.");
        return compact.sheets.filter(sheet => sameLeague(sheet) && sheet.status === "ready" && sheet.league?.season === season
            && sheet.league?.week != null && sheet.league.week < week && Array.isArray(sheet.teams));
    }
    const base = dataBase + "beer-league-history/";
    const index = await fetchJson(base + "index.json") as unknown as {snapshots: Snapshot[]};
    if (!Array.isArray(index.snapshots)) throw new Error("Invalid league history index.");
    const sheets = await Promise.all(latestSandbaggerSnapshots(index.snapshots, season, week).map(async snapshot => {
        const sheet = await fetchJson(base + snapshot.json) as unknown as BeerLeagueData;
        if (sheet.status !== "ready" || sheet.league?.season !== season || sheet.league?.week !== snapshot.week
            || !Array.isArray(sheet.teams)) throw new Error("Invalid archived league sheet.");
        return sheet;
    }));
    return sheets.filter(sameLeague);
}

function validTotals(p: BeerPlayer): boolean {
    return Number.isInteger(p.games) && p.games >= 0 && Number.isInteger(p.pins)
        && p.pins >= 0 && p.pins <= p.games * 300;
}

// A cumulative six-game pinfall is exact. If a player crosses six during a
// recorded week, subtract only the verified scratch scores after game six.
function sixGamePins(p: BeerPlayer): number | null {
    if (!validTotals(p) || p.games < 6) return null;
    if (p.games === 6) return p.pins;
    const extra = p.games - 6;
    if (extra >= p.weekScores.length || p.weekScores.length !== p.weekScoresRaw.length) return null;
    if (!p.weekScoresRaw.every((raw, i) => /^\d+$/.test(raw) && Number(raw) === p.weekScores[i])) return null;
    const scores = p.weekScores;
    if (!scores.every(score => score != null && Number.isInteger(score) && score >= 0 && score <= 300)) return null;
    const pins = p.pins - scores.slice(-extra).reduce<number>((total, score) => total + (score ?? 0), 0);
    return pins >= 0 && pins <= 1800 ? pins : null;
}

export function buildSandbaggerRows<T extends SandbaggerPlayer>(players: T[], current: BeerLeagueData, history: BeerLeagueData[]): SandbaggerRow<T>[] {
    const season = current.league?.season;
    const week = current.league?.week;
    const sheets = history.filter(sheet => season && sheet.league?.season === season
        && week != null && sheet.league.week != null && sheet.league.week < week)
        .sort((a,b) => (a.league?.week ?? 0) - (b.league?.week ?? 0));
    const baselines = new Map<string, {pins: number; exact: boolean}>();
    for (const sheet of [...sheets, current]) {
        const groups = new Map<string, BeerPlayer[]>();
        for (const p of [...sheet.teams.flatMap(team => team.players), ...(sheet.substitutes ?? [])]) {
            const key = normalizePlayerName(p.name);
            groups.set(key, [...(groups.get(key) ?? []), p]);
        }
        for (const [key, group] of groups) {
            if (!key || group.length !== 1) continue;
            const p = group[0];
            const pins = sixGamePins(p);
            if (pins == null) continue;
            const exact = p.games === 6;
            if (exact || !baselines.get(key)?.exact) baselines.set(key, {pins, exact});
        }
    }
    const counts = new Map<string, number>();
    for (const p of players) {
        const key = normalizePlayerName(p.name);
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return players.map((player): SandbaggerRow<T> => {
        const key = normalizePlayerName(player.name);
        const baseline = counts.get(key) === 1 ? baselines.get(key)?.pins : undefined;
        const firstAverage = baseline == null ? null : baseline / 6;
        const unranked = (reason: string): SandbaggerRow<T> => ({player, firstAverage, laterAverage: null, difference: null, reason});
        if (!validTotals(player)) return unranked("Invalid score totals");
        if (player.games < 7) return unranked("Fewer than 7 games");
        if (baseline == null || player.pins < baseline || player.pins - baseline > (player.games - 6) * 300)
            return unranked("First six not verified");
        const laterAverage = (player.pins - baseline) / (player.games - 6);
        return {player, firstAverage, laterAverage, difference: laterAverage - baseline / 6, reason: null};
    }).sort((a,b) => (b.difference ?? -Infinity) - (a.difference ?? -Infinity)
        || a.player.name.localeCompare(b.player.name) || a.player.teamName.localeCompare(b.player.teamName));
}
