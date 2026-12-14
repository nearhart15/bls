const clientId = "378489326386-i3g5pir3vec8tj5mah8m0vmglsau2ols.apps.googleusercontent.com";
const base = import.meta.env.BASE_URL;
const pendingKey = "bls-google-return:" + base;
const maxAge = 10 * 60 * 1000;

export function installed() {
    return ("standalone" in navigator && navigator.standalone === true)
        || (typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches);
}

export function canRedirect() {
    return location.origin === "https://nearhart15.github.io"
        && (base === "/bls/" || base === "/bls/preview/beer-league-pdf-import-test/");
}

// Use a distinct query so iOS reopens the in-scope app with a full navigation.
// Only the challenge is persisted. Firebase verifies the Google token on return.
export function googleUrl() {
    if (!canRedirect()) throw Error("Unregistered Google return URL");
    const state = crypto.randomUUID();
    const nonce = crypto.randomUUID();
    const route = location.hash.startsWith("#/") ? location.hash : "";
    sessionStorage.setItem(pendingKey, JSON.stringify({state, nonce, route, started: Date.now()}));
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: location.origin + base + "?signin=google",
        response_type: "id_token",
        scope: "openid email profile",
        prompt: "select_account",
        state, nonce,
    }).toString();
    return url.href;
}

export function googleReturn(): string | null {
    if (!canRedirect() || location.search !== "?signin=google") return null;
    const params = new URLSearchParams(location.hash.slice(1));
    // Clear the fragment before the router, analytics or Firebase can observe it.
    history.replaceState(null, "", base);
    const raw = sessionStorage.getItem(pendingKey);
    sessionStorage.removeItem(pendingKey);
    if (!raw) throw Error("No sign-in in progress");
    const pending = JSON.parse(raw) as {state: string; nonce: string; started: number; route: string};
    const age = Date.now() - pending.started;
    if (!pending.state || pending.state !== params.get("state") || !Number.isFinite(age) || age < 0 || age > maxAge) {
        throw Error("Unexpected sign-in response");
    }
    if (pending.route.startsWith("#/")) history.replaceState(null, "", base + pending.route);
    const token = params.get("id_token");
    if (!token || params.has("error")) throw Error("Sign-in cancelled");
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(payload)) as {nonce?: string; aud?: string};
    if (!pending.nonce || claims.nonce !== pending.nonce || claims.aud !== clientId) {
        throw Error("Unexpected sign-in challenge");
    }
    return token;
}
