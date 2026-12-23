import {comparisonColors} from "./charts/chart-theme";
import {createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, useSyncExternalStore, type FC, type PropsWithChildren} from "react";
import {readStorage, writeStorage} from "./safe-storage";

export const designs = {
    classic: "Classic",
    "blue-lane": "Blue Lane",
    "league-sheet": "League Sheet",
    clubhouse: "Clubhouse",
    scoreboard: "Scoreboard",
    cardinal: "Cardinal",
    "burnt-orange": "Burnt Orange",
} as const;
export type Design = keyof typeof designs;
export type ThemeMode = "light" | "dark";
type Preference = ThemeMode | "system";

export const designIds = Object.keys(designs) as Design[];
const DESIGN_KEY = "bls-design";
const systemQuery = "(prefers-color-scheme: dark)";

// Retain the existing preference for Classic. Mirror these keys in public/theme-init.js.
const modeKey = (design: Design) => design === "classic" ? "bls-theme" : "bls-theme." + design;
function readPreference(design: Design): Preference {
    const saved = readStorage(modeKey(design));
    return saved === "light" || saved === "dark" ? saved : "system";
}
function readDesign(): Design {
    const saved = readStorage(DESIGN_KEY);
    return designIds.find(id => id === saved) ?? "classic";
}
function subscribeToSystem(update: () => void) {
    const media = window.matchMedia(systemQuery);
    media.addEventListener("change", update);
    return () => { media.removeEventListener("change", update); };
}
const prefersDark = () => window.matchMedia(systemQuery).matches;

interface ThemeContextValue {
    design: Design;
    theme: ThemeMode;
    preference: Preference;
    chooseDesign: (next: Design) => void;
    chooseMode: (next: Preference) => void;
}
const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export const ThemeProvider: FC<PropsWithChildren> = ({children}) => {
    const [design, setDesign] = useState(readDesign);
    // Retain settings for the session even if the browser blocks local storage.
    const [preferences, setPreferences] = useState(() =>
        Object.fromEntries(designIds.map(id => [id, readPreference(id)])) as Record<Design, Preference>
    );
    const dark = useSyncExternalStore(subscribeToSystem, prefersDark, () => false);
    const preference = preferences[design];
    const theme = preference === "system" ? (dark ? "dark" : "light") : preference;

    useLayoutEffect(() => {
        const root = document.documentElement;
        root.dataset.design = design;
        root.dataset.bsTheme = theme;
        root.style.colorScheme = theme;
        const [a, b] = comparisonColors(theme, design);
        root.style.setProperty("--bls-compare-a", a);
        root.style.setProperty("--bls-compare-b", b);
        root.style.setProperty("--bls-compare-ink", theme === "dark" ? "#101215" : "#fff");
        const background = window.getComputedStyle(root).getPropertyValue("--bls-page-bg").trim();
        if (background) document.querySelectorAll('meta[name="theme-color"]').forEach(meta => {
            meta.setAttribute("content", background);
        });
    }, [design, theme]);

    const chooseDesign = useCallback((id: Design) => {
        setDesign(id);
        writeStorage(DESIGN_KEY, id);
    }, []);
    const chooseMode = useCallback((mode: Preference) => {
        setPreferences(current => ({...current, [design]: mode}));
        writeStorage(modeKey(design), mode === "system" ? null : mode);
    }, [design]);
    const value = useMemo(
        () => ({theme, design, preference, chooseDesign, chooseMode}),
        [theme, design, preference, chooseDesign, chooseMode]
    );
    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
    const ctx = useContext(ThemeContext);
    if (!ctx) throw new Error("useTheme must be used within a ThemeProvider");
    return ctx;
}

// Standalone components can render without the site's theme provider.
export function useDesign(): Design | undefined {
    return useContext(ThemeContext)?.design;
}
