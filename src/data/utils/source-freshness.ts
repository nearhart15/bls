import {normalizeResultsDate} from "./results-date";
export {normalizeResultsDate} from "./results-date";
import type {LeagueDetails} from "../league/league-details";

export interface SourceFreshness {
    resultsThrough: string | null;
    season?: string;
}

interface FreshnessSnapshot {
    frame: Readonly<Record<string, SourceFreshness>>;
    api: SourceFreshness | null;
}

let snapshot: FreshnessSnapshot = {frame: {}, api: null};
const listeners = new Set<() => void>();

export function frameFreshness(league: LeagueDetails, teamId?: string): SourceFreshness {
    let resultsThrough: string | null = null;
    const teams = teamId ? league.teams.filter(team => team.id === teamId) : league.teams;
    for (const team of teams) {
        for (const matchup of team.matchups) {
            // Scheduled dates, empty score placeholders, and blind-only lineups
            // do not establish that any bowling results have been received.
            const hasPlayedGame = matchup.scores?.playerScores.some(player =>
                player.games.some(game => !game.blind && !game.vacant)
            );
            if (!hasPlayedGame) continue;
            const played = matchup.bowlDate ?? matchup.scheduledDate;
            const date = played?.isValid() ? normalizeResultsDate(played.format("YYYY-MM-DD")) : null;
            if (date && (!resultsThrough || date > resultsThrough)) resultsThrough = date;
        }
    }
    return {resultsThrough, season: league.season};
}

/** Called by existing loaders, so displaying freshness adds no data requests. */
export function recordFrameFreshness(league: LeagueDetails): void {
    if (!league.id) return;
    const next = frameFreshness(league);
    const previous = snapshot.frame[league.id];
    if (previous?.resultsThrough === next.resultsThrough && previous?.season === next.season) return;
    snapshot = {...snapshot, frame: {...snapshot.frame, [league.id]: next}};
    listeners.forEach(listener => { listener(); });
}

export function recordApiFreshness(data: {status?: string; league?: {date?: string | null; season?: string | null}}): void {
    if (data.status !== "ready") return;
    const next = {resultsThrough: normalizeResultsDate(data.league?.date), season: data.league?.season ?? undefined};
    if (snapshot.api?.resultsThrough === next.resultsThrough && snapshot.api?.season === next.season) return;
    snapshot = {...snapshot, api: next};
    listeners.forEach(listener => { listener(); });
}

export function subscribeToFreshness(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

export function freshnessSnapshot(): FreshnessSnapshot { return snapshot; }

export function latestFrameResults(frame: Readonly<Record<string, SourceFreshness>>): string | null {
    return Object.values(frame).reduce<string | null>((latest, source) =>
        source.resultsThrough && (!latest || source.resultsThrough > latest) ? source.resultsThrough : latest,
    null);
}
