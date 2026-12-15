import {normalizePlayerName} from "../../data/league/beer-sheet";
import type {PlayerListEntry} from "../../data/player/player-aggregate";
import type {DataSource} from "./data-source";
import type {MyPlayer, PlayerPair} from "./my-player";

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

export function playerTeams(frame: PlayerListEntry[] | null, api: PlayerListEntry[] | null) {
    const teams = new Map<string, Team>();
    function add(source: DataSource, players: PlayerListEntry[] | null) {
        for (const player of players ?? []) {
            for (const slice of player.appearanceSlices) {
                const {leagueId, teamId, season} = slice;
                const name = slice.teamName.trim();
                const key = normalizePlayerName(name.replace(/&/g, "and"));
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
