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
};

export function warmTabs() {
    const connection = (navigator as Navigator & {connection?: {saveData?: boolean; effectiveType?: string}}).connection;
    if (connection?.saveData || connection?.effectiveType?.includes("2g")) return;

    const warm = () => {
        // A failed speculative import must not interrupt the current page.
        void Promise.allSettled(Object.values(tabModules).map(load => load()));
    };
    if (typeof window.requestIdleCallback === "function") {
        const id = window.requestIdleCallback(warm, {timeout: 150});
        return () => { window.cancelIdleCallback(id); };
    }
    const id = window.requestAnimationFrame(warm);
    return () => { window.cancelAnimationFrame(id); };
}
