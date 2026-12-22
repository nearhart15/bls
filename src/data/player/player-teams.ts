import {normalizePlayerName} from "../league/beer-sheet";
import type {PlayerListEntry} from "./player-aggregate";
import {normalizedTeamName} from "../league/league-comparison";
type DataSource = "frame" | "api";
export interface MyPlayer {leagueId: string; teamId: string; playerId: string}
export type PlayerPair = Partial<Record<DataSource, MyPlayer>>;
export type RosterEntry = Pick<PlayerListEntry,"id"|"name"> & {
    appearanceSlices: Pick<PlayerListEntry["appearanceSlices"][number],"leagueId"|"teamId"|"season"|"teamName">[]
};

interface Entry extends MyPlayer {
    season: string;
    name: string;
}

interface Team {
    name: string;
    frame: Map<string, Entry>;
    api: Map<string, Entry>;
}

function matches(short: string, full: string) {
    const [first, last, ...rest] = short.trim().split(/\s+/);
    const parts = full.trim().split(/\s+/);
    if (normalizePlayerName(short) === normalizePlayerName(full)) return true;
    if (rest.length || parts.length < 2 || normalizePlayerName(first) !== normalizePlayerName(parts[0])) return false;
    return !last || (normalizePlayerName(last).length === 1 &&
        normalizePlayerName(parts[parts.length - 1]).startsWith(normalizePlayerName(last)));
}

function choice({leagueId, teamId, playerId}: Entry): MyPlayer {
    return {leagueId, teamId, playerId};
}

function roster(team: Team) {
    const frame = [...team.frame.values()];
    const api = [...team.api.values()];
    const players: {id: string; name: string; pair: PlayerPair}[] = [];
    const paired = new Set<string>();
    for (const player of frame) {
        // Short names must identify exactly one teammate in both directions.
        const candidates = api.filter(other => matches(player.name, other.name));
        const other = candidates.length === 1 ? candidates[0] : undefined;
        const pair: PlayerPair = {frame: choice(player)};
        let name = player.name;
        if (other && frame.filter(row => matches(row.name, other.name)).length === 1) {
            name = other.name;
            pair.api = choice(other);
            paired.add(other.playerId);
        }
        players.push({id: player.playerId, name, pair});
    }
    for (const player of api) {
        if (!paired.has(player.playerId)) players.push({id: player.playerId, name: player.name, pair: {api: choice(player)}});
    }
    return players.sort((a, b) => a.name.localeCompare(b.name));
}

export function playerTeams(frame: readonly RosterEntry[] | null, api: readonly RosterEntry[] | null) {
    const teams = new Map<string, Team>();
    function add(source: DataSource, players: readonly RosterEntry[] | null) {
        for (const player of players ?? []) {
            for (const slice of player.appearanceSlices) {
                const {leagueId, teamId, season} = slice;
                const name = slice.teamName.trim();
                const key = normalizedTeamName(name);
                if (!key || !leagueId || !teamId) continue;
                const team = teams.get(key) ?? {name, frame: new Map<string, Entry>(), api: new Map<string, Entry>()};
                teams.set(key, team);
                const previous = team[source].get(player.id);
                if (!previous || previous.season < season) {
                    team[source].set(player.id, {leagueId, teamId, season, playerId: player.id, name: player.name});
                }
            }
        }
    }
    add("frame", frame);
    add("api", api);
    return [...teams].map(([id, team]) => ({id, name: team.name, players: roster(team), shared: team.frame.size > 0 && team.api.size > 0}))
        .sort((a, b) => Number(b.shared) - Number(a.shared) || a.name.localeCompare(b.name));
}

/** Accept only one-to-one matches, including across multiple team appearances. */
export function linkedPlayers(frame: readonly RosterEntry[], api: readonly RosterEntry[]) {
    const forward = new Map<string, Set<string>>();
    const reverse = new Map<string, Set<string>>();
    for (const team of playerTeams(frame, api)) for (const {pair} of team.players) {
        const a = pair.frame?.playerId, b = pair.api?.playerId;
        if (!a || !b || b.startsWith("api-unresolved-")) continue;
        forward.set(a,(forward.get(a) ?? new Set<string>()).add(b));
        reverse.set(b,(reverse.get(b) ?? new Set<string>()).add(a));
    }
    const byFrame = new Map<string,string>(), byApi = new Map<string,string>();
    for (const [a, candidates] of forward) {
        const b = [...candidates][0];
        if (candidates.size !== 1 || reverse.get(b)?.size !== 1) continue;
        byFrame.set(a,b);
        byApi.set(b,a);
    }
    return {byFrame,byApi};
}
