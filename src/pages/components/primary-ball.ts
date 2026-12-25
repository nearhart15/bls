import {useSyncExternalStore} from "react";
import {readStorage, writeStorage} from "./safe-storage";

const key = "bls-primary-ball";
export const primaryBallMaxLength = 128;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

function readBall() {
    return (readStorage(key) ?? "").trim().slice(0, primaryBallMaxLength);
}

export function usePrimaryBall() {
    return useSyncExternalStore(subscribe, readBall, () => "");
}

export function savePrimaryBall(value: string) {
    const ball = value.trim().slice(0, primaryBallMaxLength);
    if (!writeStorage(key, ball || null)) return false;
    listeners.forEach(listener => { listener(); });
    return true;
}
