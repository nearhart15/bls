import {canonicalPlayerId} from "../player/api-identity";
export type PracticeSource = "frame" | "api";

export interface PracticeSession {
    id: string;
    kind?: "practice";
    playerId: string;
    playerName: string;
    source: PracticeSource;
    date: string;
    scores: number[];
    frames?: string[][];
    createdAt: number;
}

const DB_NAME = "bls-practice";
const STORE_NAME = "sessions";
export const PRACTICE_CHANGED = "bls-practice-changed";
export const MAX_PHOTO_BYTES = 20 * 1024 * 1024;
export const ACCEPTED_PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);

function openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 2);
        request.onupgradeneeded = event => {
            const db = request.result;
            if (event.oldVersion === 0) {
                const store = db.createObjectStore(STORE_NAME, {keyPath: "id"});
                store.createIndex("player", ["source", "playerId"]);
            } else if (event.oldVersion === 1) {
                // Preserve scores already entered with v1 while removing saved photos.
                const cursorRequest = request.transaction!.objectStore(STORE_NAME).openCursor();
                cursorRequest.onsuccess = () => {
                    const cursor = cursorRequest.result;
                    if (!cursor) return;
                    const record = cursor.value as PracticeSession & {photo?: Blob};
                    delete record.photo;
                    cursor.update(record);
                    cursor.continue();
                };
            }
        };
        request.onsuccess = () => { resolve(request.result); };
        request.onerror = () => { reject(request.error ?? new Error("Could not open practice storage.")); };
    });
}

async function transact<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore, resolve: (value: T) => void, reject: (reason?: unknown) => void) => void): Promise<T> {
    const db = await openDatabase();
    return new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, mode);
        const store = transaction.objectStore(STORE_NAME);
        transaction.oncomplete = () => { db.close(); };
        transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error("Practice storage failed.")); };
        action(store, resolve, reject);
    });
}

export async function savePracticeSession(session: PracticeSession): Promise<void> {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, "readwrite");
        transaction.objectStore(STORE_NAME).put({...session, kind: "practice"});
        transaction.oncomplete = () => { db.close(); resolve(); };
        transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error("Could not save practice session.")); };
    });
    window.dispatchEvent(new Event(PRACTICE_CHANGED));
}

export async function listPracticeSessions(source: PracticeSource, playerId: string): Promise<PracticeSession[]> {
    const sessions = await transact<PracticeSession[]>("readonly", (store, resolve, reject) => {
        // Legacy IDs vary only in their last numeric slot. Read aliases without rewriting stored records.
        const canonical = source === "api" ? canonicalPlayerId(playerId) : playerId;
        const prefix = canonical.slice(0, -1);
        const query = source === "api" && /^api-(?:\d+|sub)-.+-0$/.test(canonical)
            ? IDBKeyRange.bound([source, prefix], [source, prefix + "\uffff"])
            : [source, canonical];
        const request = store.index("player").getAll(query);
        request.onsuccess = () => { resolve((request.result as PracticeSession[]).filter(row =>
            (source === "api" ? canonicalPlayerId(row.playerId) : row.playerId) === canonical)); };
        request.onerror = () => { reject(request.error ?? new Error("Could not read practice sessions.")); };
    });
    return sessions.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}

export async function deletePracticeSession(id: string): Promise<void> {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, "readwrite");
        transaction.objectStore(STORE_NAME).delete(id);
        transaction.oncomplete = () => { db.close(); resolve(); };
        transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error("Could not delete practice session.")); };
    });
    window.dispatchEvent(new Event(PRACTICE_CHANGED));
}

export function parsePracticeScores(values: string[]): number[] | null {
    const entered = values.map(value => value.trim()).filter(Boolean);
    if (!entered.length || !entered.every(value => /^\d{1,3}$/.test(value))) return null;
    const scores = entered.map(Number);
    return scores.every(score => Number.isInteger(score) && score >= 0 && score <= 300) ? scores : null;
}
