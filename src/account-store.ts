import type {GoTrueClient} from "@supabase/auth-js";
import {readStorage, setProfileStorage, writeStorage} from "./pages/components/safe-storage";
import {designIds} from "./pages/components/theme";

export const configured = !!import.meta.env.AUTH_URL;
export const demos = ["Demo 1", "Demo 2"] as const;
const active = "bb-preview-active";
const keys = new Set([
    "bls-home-bowler-api", "bls-home-bowler-frame", "bls-data-source", "bls-motion", "bls-design",
    ...designIds.map(id => id === "classic" ? "bls-theme" : "bls-theme." + id),
]);
type Settings = Record<string, string>;
function settings(input: unknown): Settings {
    if (!input || typeof input !== "object") return {};
    return Object.fromEntries(Object.entries(input).filter(([key, value]) =>
        keys.has(key) && typeof value === "string" && value.length <= 128));
}

let client: GoTrueClient | undefined;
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

function localProfile(name: string) {
    profile = name;
    const storageKey = "bb-preview-" + name.replace(" ", "-");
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

function cloudProfile(auth: GoTrueClient, id: string, name: string, saved: unknown) {
    profile = name;
    const values = settings(saved);
    let revision = 0;
    function save() {
        const current = ++revision;
        retry = undefined;
        report("Saving…");
        const snapshot = {...values};
        pending = pending.then(async () => {
            const session = await auth.getSession();
            if (session.data.session?.user.id !== id) throw Error("Session changed");
            const {error} = await auth.updateUser({data: {boom_board_preview: snapshot}});
            if (error) throw error;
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
            save();
            return true;
        },
    });
    auth.onAuthStateChange((event, session) => {
        if (event === "SIGNED_OUT" || (session && session.user.id !== id)) location.reload();
    });
}

export async function initialize() {
    const demo = demos.find(name => name === readStorage(active));
    localProfile(!configured && demo ? demo : "Guest");
    if (!configured) return;

    const params = new URLSearchParams(location.search);
    const code = params.get("code");
    const failed = params.has("error") || location.hash.startsWith("#error=");
    if (code || failed) history.replaceState(null, "", location.pathname);
    try {
        const {AuthClient} = await import("@supabase/auth-js");
        const key = import.meta.env.AUTH_KEY;
        // Give each tab its own session so a different login cannot redirect pending writes.
        const tab = sessionStorage.getItem("bb-auth-tab") ?? crypto.randomUUID();
        sessionStorage.setItem("bb-auth-tab", tab);
        client = new AuthClient({
            url: import.meta.env.AUTH_URL + "/auth/v1",
            headers: {apikey: key, Authorization: "Bearer " + key},
            storageKey: "bb-preview-" + tab,
            storage: sessionStorage,
            flowType: "pkce",
            detectSessionInUrl: false,
        });
        if (failed || (code && (await client.exchangeCodeForSession(code)).error)) {
            report("Sign-in didn’t finish. Please try again.");
            return;
        }
        if (!(await client.getSession()).data.session) return;
        const {data: {user}, error} = await client.getUser();
        if (error || !user) throw Error("Profile unavailable");
        cloudProfile(client, user.id, user.email ?? "Signed in", user.user_metadata.boom_board_preview);
    } catch {
        report("Account unavailable. Using guest preferences.");
    }
}

export function switchLocal(name: typeof demos[number] | null) {
    if (writeStorage(active, name)) location.reload();
    else report("Allow browser storage to switch profiles.");
}

export async function signIn(provider: "apple" | "google") {
    try {
        if (!client) throw Error("Account unavailable");
        const {error} = await client.signInWithOAuth({
            provider, options: {redirectTo: location.origin + location.pathname},
        });
        if (error) throw error;
    } catch {
        report("Sign-in unavailable. Reload to try again.");
    }
}

export async function signOut() {
    await pending;
    if (retry && !window.confirm("Sign out and discard unsaved preferences?")) return;
    try {
        if (!client || (await client.signOut({scope: "local"})).error) throw Error("Sign out failed");
    } catch {
        report("Couldn’t sign out. Try again or close this tab.");
    }
}
