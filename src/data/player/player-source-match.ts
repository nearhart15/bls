import {linkedPlayers} from "./player-teams";
import {normalizePlayerName} from "../league/beer-sheet";
import type {PlayerListEntry} from "./player-aggregate";

// The frame archive labels this bowler by first name only.
const apiNamesByFrameId = new Map([["ne1", "Nick Earhart"]]);

export function findApiPlayerForFrameProfile(
    frameId: string,
    frameName: string | undefined,
    apiPlayers: readonly PlayerListEntry[] | null,
    framePlayers?: readonly PlayerListEntry[] | null,
): PlayerListEntry | undefined {
    const name = apiNamesByFrameId.get(frameId) ?? frameName ?? frameId;
    const normalizedName = normalizePlayerName(name);
    if (!apiPlayers) return undefined;
    if (framePlayers?.length) {
        const linked = linkedPlayers(framePlayers,apiPlayers).byFrame.get(frameId);
        if (linked) return apiPlayers.find(p => p.id === linked);
    }
    const matches = apiPlayers.filter(p => normalizePlayerName(p.name) === normalizedName);
    return matches.length === 1 && !matches[0].id?.startsWith("api-unresolved-") ? matches[0] : undefined;
}
