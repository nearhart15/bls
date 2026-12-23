// Share the import paths with React.lazy. Warming code does not mount pages
// or start their data requests.
export const tabModules = {
    home: () => import("./home"),
    league: () => import("./league"),
    standings: () => import("./beer-league"),
    player: () => import("./player"),
    settings: () => import("./settings"),
    scene: () => import("./components/page-scene"),
    apiList: () => import("./components/player/api-player-list"),
    leagueDisplay: () => import("./components/league/league-display"),
    team: () => import("./components/league/league-team-details"),
    otherTeams: () => import("./components/league/league-other-teams"),
    handicap: () => import("./components/player/handicap-guide"),
    detail: () => import("./components/player/player-detail"),
    apiDetail: () => import("./components/player/api-player-detail"),
    compare: () => import("./components/player/player-compare"),
    apiCompare: () => import("./components/player/api-player-compare"),
    leaderboard: () => import("./components/player/player-leaderboard"),
    apiLeaderboard: () => import("./components/player/api-player-leaderboard"),
    teamCompare: () => import("./team-compare"),
    practice: () => import("./practice"),
    scores: () => import("./score-utils"),
    pinfall: () => import("./pinfall-input"),
    studio: () => import("./studio/studio"),
};

type Screen = keyof typeof tabModules;
type Source = "frame" | "api";

export function routeScreens(hash: string, source: Source): Screen[] {
    const [path, query] = hash.replace(/^#/, "").split("?");
    const [, route, id, team] = path.split("/");
    const linked = new URLSearchParams(query).get("source");
    const api = (linked === "api" || linked === "frame" ? linked : source) === "api";
    switch (route) {
        case "": return ["home"];
        case "league": return team ? ["league", "leagueDisplay", "team"] : ["league", "leagueDisplay"];
        case "beer-league": return ["standings"];
        case "settings": return ["settings"];
        case "team": return ["teamCompare"];
        case "practice": return ["practice"];
        case "score-utils": return ["scores"];
        case "pinfall-input": return ["pinfall"];
        case "studio": return ["studio"];
        case "player":
            if (id === "handicap") return ["player", "handicap"];
            if (id === "compare") return ["player", api ? "apiCompare" : "compare"];
            if (id === "leaderboard") return ["player", api ? "apiLeaderboard" : "leaderboard"];
            if (id) return ["player", id.startsWith("api-") ? "apiDetail" : "detail"];
            return source === "api" ? ["player", "apiList"] : ["player"];
        default: return [];
    }
}

const started = new Set<Screen>();
function warm(screens: Screen[]) {
    return Promise.allSettled(screens.filter(key => !started.has(key)).map(key => {
        started.add(key);
        return tabModules[key]().catch(() => { started.delete(key); });
    }));
}

function constrained() {
    const connection = (navigator as Navigator & {connection?: {saveData?: boolean; effectiveType?: string}}).connection;
    return connection?.saveData || connection?.effectiveType?.includes("2g");
}

export function warmEntry(source: Source) {
    const screens = routeScreens(window.location.hash || "/", source);
    if (screens.length && screens[0] !== "home") screens.push("scene");
    void warm(constrained() ? screens.slice(0, 1) : screens);
}

export function warmTabs(source: Source) {
    if (constrained()) return;
    const batches: Screen[][] = [
        ["home", "league", "standings", "player", "settings", "scene"],
        source === "api" ? ["apiList", "apiDetail"] : ["leagueDisplay", "detail"],
        ["team", "otherTeams", "teamCompare"],
        source === "api" ? ["apiCompare", "apiLeaderboard"] : ["compare", "leaderboard"],
        ["practice", "scores"],
    ];
    let first = true;
    let stopped = false;
    let cancel: (() => void) | undefined;
    function schedule() {
        if (stopped || !batches.length || constrained()) return;
        const run = () => {
            const batch = batches.shift();
            if (batch && !stopped) void warm(batch).then(schedule);
        };
        if (typeof window.requestIdleCallback === "function") {
            const id = window.requestIdleCallback(run, {timeout: first ? 150 : 1500});
            cancel = () => { window.cancelIdleCallback(id); };
        } else {
            const id = window.setTimeout(run, first ? 16 : 350);
            cancel = () => { window.clearTimeout(id); };
        }
        first = false;
    }
    schedule();

    function intent(event: Event) {
        const link = event.target instanceof Element ? event.target.closest("a") : null;
        if (!link || link.origin !== window.location.origin || link.pathname !== window.location.pathname
            || !link.hash.startsWith("#/") || constrained()) return;
        void warm(routeScreens(link.hash, source));
    }
    const events = ["pointerover", "focusin", "pointerdown"];
    events.forEach(name => { document.addEventListener(name, intent); });
    return () => {
        stopped = true;
        cancel?.();
        events.forEach(name => { document.removeEventListener(name, intent); });
    };
}
