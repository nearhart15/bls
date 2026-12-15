import {useSyncExternalStore} from "react";
import type {DataSource} from "./data-source";
import {readStorage, writeStorage} from "./safe-storage";

interface MyPlayer {
    leagueId: string;
    teamId: string;
    playerId: string;
}

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

export function saveMyPlayer(source: DataSource, choice: MyPlayer | null) {
    const saved = writeStorage("bls-my-player-" + source, choice && JSON.stringify(choice));
    listeners.forEach(listener => { listener(); });
    return saved;
}

export function useMyPlayer(source: DataSource): MyPlayer | undefined {
    const raw = useSyncExternalStore(subscribe, () => readStorage("bls-my-player-" + source), () => null);
    if (!raw) return;
    try {
        const choice = JSON.parse(raw) as MyPlayer;
        if ([choice.leagueId, choice.teamId, choice.playerId].every(id => typeof id === "string" && id)) return choice;
    } catch { /* Ignore damaged preferences. */ }
}
