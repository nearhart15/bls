import {canRedirect, googleReturn, googleUrl, installed} from "./google-return";
import {readStorage, setProfileStorage, writeStorage} from "./pages/components/safe-storage";
import {designIds} from "./pages/components/theme";

const keys = new Set([
    "bls-home-order-frame", "bls-primary-ball",
    "bls-my-player-frame", "bls-my-player-api", "bls-my-player-pair",
    "bls-home-bowler-api", "bls-home-bowler-frame", "bls-data-source", "bls-motion", "bls-design",
    ...designIds.map(id => id === "classic" ? "bls-theme" : "bls-theme." + id),
]);
type Settings = Record<string, string>;
function settings(input: unknown): Settings {
    if (!input || typeof input !== "object") return {};
    return Object.fromEntries(Object.entries(input).filter(([key, value]) =>
        keys.has(key) && typeof value === "string" && value.length <= (key.startsWith("bls-my-player-") ? 512 : 128)));
}

type Firebase = typeof import("./account-firebase");
let client: Firebase | undefined;
let unavailable = false;
const interrupted = "Google sign-in didn’t finish. Try again.";
export const loadFailed = () => unavailable;
let profile = "Guest";
let status = "";
let retry: (() => void) | undefined;
export function retrySave() { retry?.(); }
export const canRetry = () => !!retry;
let pending = Promise.resolve();
const listeners = new Set<() => void>();
export function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}
export const getStatus = () => status;
export const getProfile = () => profile;
function report(message: string) {
    status = message;
    listeners.forEach(listener => { listener(); });
}

function guestProfile() {
    const storageKey = "bb-preview-Guest";
    const saved = readStorage(storageKey);
    let values: Settings = {};
    try {
        values = saved ? settings(JSON.parse(saved)) :
            settings(Object.fromEntries(Array.from(keys, key => [key, readStorage(key)])));
    } catch {
        report("Could not read this profile.");
    }
    setProfileStorage({
        keys,
        read: key => values[key] ?? null,
        write(key, value) {
            if (value === null) Reflect.deleteProperty(values, key);
            else values[key] = value;
            const ok = writeStorage(storageKey, JSON.stringify(values));
            report(ok ? "Saved on this device" : "Storage blocked. Changes last until reload.");
            return ok;
        },
    });
}

function cloudProfile(remote: Awaited<ReturnType<Firebase["preferences"]>>) {
    const values = settings(remote.saved);
    const dirty = new Map<string, number>();
    let revision = 0;
    function save() {
        const current = ++revision;
        retry = undefined;
        report("Saving…");
        const snapshot = {...values};
        const changes = new Map(dirty);
        pending = pending.then(async () => {
            const changed = [...changes.keys()].filter(key => dirty.get(key) === changes.get(key));
            if (changed.length) await remote.save(snapshot, changed);
            for (const [key, version] of changes) {
                if (dirty.get(key) === version) dirty.delete(key);
            }
            if (current === revision) report("Saved to account");
        }).catch(() => {
            if (current !== revision) return;
            retry = save;
            report("Changes unsaved. Check your connection and try again.");
        });
    }
    setProfileStorage({
        keys,
        read: key => values[key] ?? null,
        write(key, value) {
            if (value === null) Reflect.deleteProperty(values, key);
            else values[key] = value;
            dirty.set(key, revision + 1);
            save();
            return true;
        },
    });
}

export async function initialize() {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let expired = false;
    // Production guests keep using the established keys read by theme-init.js.
    if (import.meta.env.MODE !== "production" || import.meta.env.BASE_URL !== "/bls/") guestProfile();
    async function restore() {
        let token: string | null = null;
        try { token = googleReturn(); }
        catch { report(interrupted); }
        const firebase = await import("./account-firebase");
        if (expired) return;
        client = firebase;
        if (token) {
            try { await firebase.completeLogin(token); }
            catch { if (!expired) report(interrupted); }
        }
        if (expired) return;
        const user = await firebase.currentUser();
        if (!user || expired) return;
        profile = user.email ?? "Signed in";
        firebase.watchUser(user.uid);
        const remote = await firebase.preferences(user.uid);
        if (!expired) cloudProfile(remote);
    }
    try {
        await Promise.race([
            restore(),
            new Promise<never>((_, reject) => {
                timer = setTimeout(() => { expired = true; reject(Error("Timeout")); }, 8000);
            }),
        ]);
    } catch {
        unavailable = true;
        report("Account unavailable. Changes apply to guest settings only.");
    } finally {
        clearTimeout(timer);
    }
}

export function redirectLogin() {
    try {
        const url = googleUrl();
        report("");
        location.assign(url);
    } catch {
        report("Allow website storage and try signing in again.");
    }
}

export async function signIn() {
    if (canRedirect() && installed()) {
        redirectLogin();
        return;
    }
    if (!client) return;
    const timeout = setTimeout(() => {
        if (status === "Opening Google…") report(interrupted);
    }, 60000);
    try {
        report("Opening Google…");
        await client.login();
        location.reload();
    } catch (error) {
        const blocked = error instanceof Error && "code" in error && error.code === "auth/popup-blocked";
        report(blocked ? "Allow pop-ups for this site and try again." : interrupted);
    } finally {
        clearTimeout(timeout);
    }
}

export async function signOut() {
    let draining;
    do {
        draining = pending;
        await draining;
    } while (pending !== draining);
    if (retry && !window.confirm("Sign out and discard unsaved preferences?")) return;
    try {
        await client?.logout();
    } catch {
        report("Couldn’t sign out. Try again or close this tab.");
    }
}
