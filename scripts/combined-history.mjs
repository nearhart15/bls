import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {normalizeName} from "./import-utils.mjs";
import {buildPlayerHistory, buildLeagueWeekHistory, compactLeagueWeekHistory} from "./backfill-leaguesecretary-history.mjs";

// LeagueSecretary printed recaps for dates missing from the center's archived sheets.
// https://www.leaguesecretary.com/bowling-centers/arapahoe-bowling-center/bowling-leagues/beer-fall-2026/league/recaps-png/133016/2026/f/{week}?page={page}
// Team 18. Each row contains name, entering handicap and the three scratch scores.
// Omit blind scores (Luke in week 7, Bindul in week 8).
const recaps = [
    [6, "2026-10-08", [ // page 4, lane 33
        ["Zach Wilhelm",90,104,110,114], ["Bindul Bhowmik",42,160,148,158],
        ["Luke Wiegand",28,235,184,182], ["Brian Grom",7,222,171,191],
    ]],
    [7, "2026-10-15", [ // page 1, lane 4
        ["Zach Wilhelm",90,123,125,110], ["Bindul Bhowmik",44,147,127,165],
        ["Brian Grom",8,181,215,172],
    ]],
    [8, "2026-10-22", [ // page 3, lane 22
        ["Nick Earhart",13,195,196,177], ["Luke Wiegand",24,121,155,144],
        ["Zach Wilhelm",90,145,103,126],
    ]],
];

// Verified against LeagueSecretary 133016, Fall 2026 Week 14 roster.
// Scope team changes and new identities to their confirmed roster numbers.
const verifiedRoster = new Map([
    ["1:davenewsom", 161], ["1:yanjmaazayat", 45], ["19:kimillsey", 303],
    ["27:hillarymosier", 174], ["36:benpurvis", 117], ["36:jordanstone", 130],
    ["40:hayleylyons", 321],
]);

export function scratchSeries(player) {
    const raw = player.weekScoresRaw;
    if (raw?.length !== 3 || !raw.every(score => /^\d{1,3}$/.test(score))) return null;
    const scores = raw.map(Number);
    if (scores.some(score => score > 300) || scores.reduce((a,b) => a+b,0) !== player.weekTotal) return null;
    return scores;
}

export function combinedHistory(root = "public/data") {
    const archive = "leaguesecretary-beer-history/";
    const read = path => JSON.parse(readFileSync(resolve(root, path), "utf8"));
    const index = read(archive + "index.json");
    const snapshots = index.snapshots.map(entry => read(archive + entry.path));
    const season = index.seasons.find(s => s.key === "2026-f");
    const identities = new Map();
    for (const p of buildPlayerHistory(snapshots)) {
        for (const name of new Set([p.name, ...p.aliases].map(normalizeName))) {
            identities.set(name, identities.has(name) ? null : p);
        }
    }
    const byDate = new Map(snapshots.map(s => [s.reporting.date, s]));
    function add(date, week, team, name, handicap, scores) {
        const normalizedName = normalizeName(name);
        const known = identities.get(normalizedName);
        const verifiedId = verifiedRoster.get(team.number + ":" + normalizedName);
        if (known === null || (known && verifiedId && !known.sourcePlayerIds.includes(verifiedId))) return;
        if (!verifiedId && !known?.history.some(h => normalizeName(h.teamName) === normalizeName(team.name))) return;
        const person = known ?? {sourcePlayerId:verifiedId, name, sourceName:name, normalizedName};
        let snapshot = byDate.get(date);
        if (!snapshot) {
            snapshot = {reporting:{date, week, label:season.label, year:season.year, seasonCode:season.seasonCode}, bowlers:[]};
            snapshots.push(snapshot);
            byDate.set(date, snapshot);
        }
        if (snapshot.reporting.week !== week) throw new Error("Conflicting week for " + date);
        if (snapshot.bowlers.some(row => row.sourcePlayerId === person.sourcePlayerId ||
            normalizeName(row.name) === normalizeName(person.name))) return;
        const pins = scores.reduce((a,b) => a+b,0);
        snapshot.bowlers.push({
            sourcePlayerId:person.sourcePlayerId, name:person.name, sourceName:person.sourceName,
            normalizedName:person.normalizedName, teamId:team.number, teamNumber:team.number, teamName:team.name,
            handicap, games:scores.map(score => ({score})), weekGames:scores.length, weekSeries:scores.length === 3 ? pins : null,
            weekPins:pins, weekAverage:Math.round(pins / scores.length * 10) / 10,
        });
    }
    const latest = new Map();
    for (const entry of read("beer-league-history/index.json").snapshots) {
        if (!/^fall-winter-2026-27\/week-\d+(?:-r\d+)?\.json$/.test(entry.json)) continue;
        if (!latest.has(entry.week) || latest.get(entry.week).revision < entry.revision) latest.set(entry.week, entry);
    }
    for (const entry of latest.values()) {
        const sheet = read("beer-league-history/" + entry.json);
        const [month, day, year] = sheet.league.date.split("/");
        const date = [year,month.padStart(2,"0"),day.padStart(2,"0")].join("-");
        if (sheet.league.name !== "Beer Fall 2026" || sheet.league.week !== entry.week) continue;
        for (const team of sheet.teams) for (const player of team.players) {
            const scores = scratchSeries(player);
            if (!scores) {
                // Keep the original game slots. Only trailing absence credits can be removed
                // without shifting games, and the prior week's totals must reconcile.
                const raw = player.weekScoresRaw ?? [];
                if (raw.length !== 3 || !/^a\d+$/i.test(raw[2]) ||
                    !raw.slice(0,2).every(v => /^\d+$/.test(v) && Number(v) <= 300)) continue;
                const previous = latest.get(entry.week - 1);
                if (!previous) continue;
                const prior = read("beer-league-history/" + previous.json).teams
                    .find(t => t.number === team.number)?.players.filter(p => p.name === player.name);
                const played = raw.slice(0,2).map(Number);
                if (prior?.length === 1 && player.games - prior[0].games === 2 &&
                    player.pins - prior[0].pins === played[0] + played[1]) {
                    add(date, entry.week, team, player.name, null, played);
                }
                continue;
            }
            const bonus = (player.weekHandicapTotal - player.weekTotal) / 3;
            const handicap = player.weekHandicapTotal != null && Number.isInteger(bonus) && bonus >= 0 ? bonus : null;
            add(date, entry.week, team, player.name, handicap, scores);
        }
    }
    for (const [week,date,rows] of recaps) for (const [name,handicap,...scores] of rows) {
        add(date, week, {number:18,name:"Pins Go Boom!"}, name, handicap, scores);
    }

    // Regenerate both views from the same games. Numeric IDs were reused between seasons.
    const files = new Map();
    const players = buildPlayerHistory(snapshots).map(player => {
        const historyFile = player.playerKey.replace(/[^a-z0-9-]+/g, "--") + ".json";
        const path = "players/" + historyFile;
        if (files.has(path)) throw new Error("Duplicate history file " + historyFile);
        files.set(path, JSON.stringify(player));
        const {history, ...fields} = player;
        return {...fields, historyFile, teamNames:[...new Set(history.map(h => h.teamName))]};
    });
    // One small current-season projection for both profile summaries and the race.
    const sheet = read("beer-league.json");
    const roster = [];
    if (sheet.league?.name === "Beer Fall 2026") for (const team of sheet.teams) {
        for (const player of team.players) {
            if (player.games <= 0) continue;
            const name = normalizeName(player.name);
            const matches = players.filter(p => [p.name, ...p.aliases].some(n => normalizeName(n) === name));
            const match = matches.length === 1 ? matches[0] : null;
            const points = match ? JSON.parse(files.get("players/" + match.historyFile)).history
                .filter(h => h.seasonKey === season.key && h.weekScores?.length) : [];
            const nights = points.map(h => h.weekScores);
            const games = nights.flat();
            const pins = games.reduce((a,b) => a + b, 0);
            const valid = games.length <= player.games && pins <= player.pins &&
                (games.length !== player.games || pins === player.pins);
            roster.push({name:player.name, team:team.number, games:player.games, pins:player.pins,
                id:valid ? match?.playerKey : undefined, nights:valid ? nights : []});
        }
    }
    files.set("season-roster.json", JSON.stringify({season:season.key, date:sheet.league?.date, roster}));
    const weeks = buildLeagueWeekHistory(snapshots);
    const dates = weeks.filter(w => w.seasonKey === season.key).map(w => w.date);
    season.lastDate = dates.at(-1);
    season.weeks = dates.length;
    const metadata = {generatedAt:read("beer-league.json").generatedAt, qualifyingTeam:index.qualifyingTeam};
    files.set("player-history-index.json", JSON.stringify({...metadata, seasons:index.seasons, importedWeeks:weeks.length, players}));
    files.set("league-week-history.json", JSON.stringify({...metadata, version:2, ...compactLeagueWeekHistory(weeks)}));
    return files;
}
