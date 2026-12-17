import {cpSync, existsSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {resolve, relative, dirname} from "node:path";

/** Source archives remain in Git for reproducibility; only runtime assets are published. */
export function copyRuntimeAssets(source = "public", destination = "dist", historyGenerated = false): void {
    const root = resolve(source);
    cpSync(root, resolve(destination), {recursive: true, filter: path => {
        const file = relative(root, path).replaceAll("\\", "/");
        if (file === "data/beer-league-history" || file.startsWith("data/beer-league-history/")) return false;
        const history = "data/leaguesecretary-beer-history/";
        if (!file.startsWith(history)) return true;
        if (historyGenerated) return false;
        const name = file.slice(history.length);
        return name === "players" || name.startsWith("players/") || ["player-history-index.json", "league-week-history.json", "season-roster.json"].includes(name);
    }});
    // Publish a compact scratch-score projection, not the original source archives.
    const historyRoot = resolve(root, "data/beer-league-history");
    const indexPath = resolve(historyRoot, "index.json");
    if (existsSync(indexPath)) {
        const {snapshots} = JSON.parse(readFileSync(indexPath, "utf8")) as {
            snapshots: {season: string; week: number; revision: number; json: string}[]
        };
        const latest = new Map<string, typeof snapshots[number]>();
        for (const snapshot of snapshots) {
            if (!/^[a-z0-9-]+\/week-\d+(?:-r\d+)?\.json$/.test(snapshot.json)) continue;
            const key = snapshot.season + ":" + snapshot.week;
            if (!latest.has(key) || latest.get(key)!.revision < snapshot.revision) latest.set(key, snapshot);
        }
        interface Score {name: string; games: number; pins: number; weekScores: (number | null)[]; weekScoresRaw: string[]}
        const project = ({name, games, pins, weekScores, weekScoresRaw}: Score) => ({name, games, pins, weekScores, weekScoresRaw});
        const sheets = [...latest.values()].map(snapshot => {
            const sheet = JSON.parse(readFileSync(resolve(historyRoot, snapshot.json), "utf8")) as {
                status: string; league: {season: string; week: number; date: string}; teams: {number: number; players: Score[]}[]; substitutes?: Score[]
            };
            if (sheet.status !== "ready" || sheet.league.season !== snapshot.season || sheet.league.week !== snapshot.week)
                throw new Error("Invalid sandbagger history snapshot: " + snapshot.json);
            return {status: sheet.status, league: {season: sheet.league.season, week: sheet.league.week, date: sheet.league.date},
                teams: sheet.teams.map(team => ({number: team.number, players: team.players.map(project)})),
                substitutes: (sheet.substitutes ?? []).map(project)};
        });
        const output = resolve(destination, "data/beer-sandbagger-history.json");
        mkdirSync(dirname(output), {recursive: true});
        writeFileSync(output, JSON.stringify({sheets}));
    }
    // OCR runs in the visitor's browser, so its worker and WebAssembly stay on our origin.
    cpSync(resolve("node_modules/tesseract.js/dist/worker.min.js"), resolve(destination, "ocr/worker.min.js"));
    cpSync(resolve("node_modules/tesseract.js-core"), resolve(destination, "ocr/core"), {recursive: true});
}
