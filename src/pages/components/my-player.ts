import {canonicalPlayerId} from "../../data/player/api-identity";
import {useSyncExternalStore} from "react";
import type {DataSource} from "./data-source";
import {readStorage, writeStorage} from "./safe-storage";

export interface MyPlayer {
    leagueId: string;
    teamId: string;
    playerId: string;
}

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

const pairKey = "bls-my-player-pair";
export type PlayerPair = Partial<Record<DataSource, MyPlayer>>;

export function saveMyPlayer(pair: PlayerPair) {
    // An empty pair also clears legacy defaults without letting them reappear.
    const raw = JSON.stringify(pair);
    if (raw.length > 512 || !writeStorage(pairKey, raw)) return false;
    listeners.forEach(listener => { listener(); });
    return true;
}

export function useMyPlayer(source: DataSource): MyPlayer | undefined {
    const raw = useSyncExternalStore(subscribe, () => readStorage(pairKey), () => null);
    const legacy = useSyncExternalStore(subscribe, () => readStorage("bls-my-player-" + source), () => null);
    try {
        const choice = raw === null ? (legacy && JSON.parse(legacy) as MyPlayer) : (JSON.parse(raw) as PlayerPair)[source];
        if (choice && [choice.leagueId, choice.teamId, choice.playerId].every(id => typeof id === "string" && id)) return source === "api" ? {...choice, playerId: canonicalPlayerId(choice.playerId)} : choice;
    } catch { /* Ignore damaged preferences. */ }
}
