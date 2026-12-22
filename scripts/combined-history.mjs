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
    ["1:tinanguyen", 292], ["16:danvonfeldt", 325],
    ["2:isaiahwarner", 1], ["12:kyleroe", 32], ["12:domitillechambon", 386],
    ["12:seanroe", 315], ["13:majorrath", 287], ["13:raynrath", 395],
    ["22:davelang", 397], ["30:ericvogel", 69], ["30:briankonczak", 60],
    ["30:mattfriesleben", 68], ["30:gregmartin", 50], ["36:shawncomegys", 106],
    ["36:brianrubin", 120], ["36:hugohellberg", 121],
]);

export function scratchSeries(player) {
    const raw = player.weekScoresRaw;
    if (raw?.length !== 3 || !raw.every(score => /^\d{1,3}$/.test(score))) return null;
    const scores = raw.map(Number);
    if (scores.some(score => score > 300) || scores.reduce((a,b) => a+b,0) !== player.weekTotal) return null;
    return scores;
}

// Match LeagueSecretary's Fall/Winter grouping used by sheetSeasonKey.
function period(league) {
    const [month, day, year] = league.date.split("/").map(Number);
    const date = [year, String(month).padStart(2,"0"), String(day).padStart(2,"0")].join("-");
    const term = /\b(fall|winter|summer)\b/i.exec([league.name, league.season].join(" "))?.[1];
    const summer = term ? term.toLowerCase() === "summer" : month >= 5 && month <= 8;
    const start = !summer && month < 7 ? year - 1 : year;
    const seasonCode = summer ? "u" : "f";
    return {date, key:start + "-" + seasonCode, year:start, seasonCode, label:(summer ? "Summer " : "Fall ") + start};
}

export function combinedHistory(root = "public/data", currentSheet) {
    const archive = "leaguesecretary-beer-history/";
    const read = path => JSON.parse(readFileSync(resolve(root, path), "utf8"));
    const index = read(archive + "index.json");
    const snapshots = index.snapshots.map(entry => read(archive + entry.path));
    const sheet = currentSheet ?? read("beer-league.json");
    const active = period(sheet.league);
    const fall = index.seasons.find(s => s.key === "2026-f");
    const identities = new Map();
    for (const p of buildPlayerHistory(snapshots)) {
        for (const name of new Set([p.name, ...p.aliases].map(normalizeName))) {
            identities.set(name, identities.has(name) ? null : p);
        }
    }
    const byDate = new Map(snapshots.map(s => [s.reporting.date, s]));
    const slots = {};
    function add(date, week, team, name, handicap, scores, positions, season = fall) {
        const normalizedName = normalizeName(name);
        const known = identities.get(normalizedName);
        const verifiedId = season.key === "2026-f" && date <= "2026-12-10" ? verifiedRoster.get(team.number + ":" + normalizedName) : undefined;
        if (known === null || (known && verifiedId && !known.sourcePlayerIds.includes(verifiedId) && known.history.some(h => h.seasonKey === season.key))) return;
        if (!verifiedId && !known?.history.some(h => normalizeName(h.teamName) === normalizeName(team.name))) return;
        const person = known ?? {name, sourceName:name, normalizedName};
        const sourcePlayerId = verifiedId ?? known.sourcePlayerId;
        let snapshot = byDate.get(date);
        if (!snapshot) {
            snapshot = {reporting:{date, week, label:season.label, year:season.year, seasonCode:season.seasonCode}, bowlers:[]};
            snapshots.push(snapshot);
            byDate.set(date, snapshot);
        }
        // The center may restart week numbering in January. Prefer the archive week for an existing date.
        if (snapshot.bowlers.some(row => row.sourcePlayerId === sourcePlayerId ||
            normalizeName(row.name) === normalizeName(person.name))) return;
        const pins = scores.reduce((a,b) => a+b,0);
        if (positions) slots[date + ":" + (known?.playerKey ?? normalizedName)] = positions;
        snapshot.bowlers.push({
            sourcePlayerId, name:person.name, sourceName:person.sourceName,
            normalizedName:person.normalizedName, teamId:team.number, teamNumber:team.number, teamName:team.name,
            handicap, games:scores.map(score => ({score})), weekGames:scores.length, weekSeries:scores.length === 3 ? pins : null,
            weekPins:pins, weekAverage:Math.round(pins / scores.length * 10) / 10,
        });
    }
    const latest = new Map();
    for (const entry of read("beer-league-history/index.json").snapshots) {
        if (!/^[a-z0-9-]+\/week-\d+(?:-r\d+)?\.json$/.test(entry.json)) continue;
        const archived = read("beer-league-history/" + entry.json);
        if (archived.league.week !== entry.week) continue;
        const season = period(archived.league);
        if (season.date < "2026-09-03" || season.date > active.date) continue;
        const group = [season.key, archived.league.name, ""].join(":");
        const key = group + entry.week;
        if (!latest.has(key) || latest.get(key).entry.revision < entry.revision)
            latest.set(key, {entry, sheet:archived, season, group});
    }
    // The latest standings can arrive before the matching archive snapshot.
    const groupKey = [active.key, sheet.league.name, ""].join(":");
    latest.set(groupKey + sheet.league.week, {entry:sheet.league, sheet, season:active, group:groupKey});
    for (const {entry, sheet, season, group} of latest.values()) {
        const {date} = season;
        for (const team of sheet.teams) for (const player of team.players) {
            let scores = scratchSeries(player);
            let positions;
            if (!scores) {
                const raw = player.weekScoresRaw ?? [];
                const previous = latest.get(group + (entry.week - 1));
                if (!previous || raw.length !== 3 || !raw.every(v => /^[aiv]?\d{1,3}$/i.test(v))) continue;
                positions = raw.flatMap((v,i) => /^\d+$/.test(v) ? [i + 1] : []);
                if (!positions.length || positions.length === 3) continue;
                scores = positions.map(slot => Number(raw[slot - 1]));
                if (scores.some(v => v > 300)) continue;
                const prior = previous.sheet.teams
                    .find(t => t.number === team.number)?.players.filter(p => p.name === player.name);
                // A partial night must match both official cumulative deltas.
                if (prior?.length !== 1 || player.games - prior[0].games !== scores.length ||
                    player.pins - prior[0].pins !== scores.reduce((a,b) => a+b,0)) continue;
            }
            // Team totals include all three slots, including any absence credits.
            const bonus = (player.weekHandicapTotal - player.weekTotal) / 3;
            const handicap = player.weekHandicapTotal != null && player.weekTotal != null &&
                Number.isInteger(bonus) && bonus >= 0 ? bonus : null;
            add(date, entry.week, team, player.name, handicap, scores, positions, season);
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
    const roster = [];
    for (const team of sheet.teams) {
        for (const player of team.players) {
            if (player.games <= 0) continue;
            const name = normalizeName(player.name);
            const matches = players.filter(p => [p.name, ...p.aliases].some(n => normalizeName(n) === name));
            const match = matches.length === 1 ? matches[0] : null;
            const points = match ? JSON.parse(files.get("players/" + match.historyFile)).history
                .filter(h => h.seasonKey === active.key && h.date <= active.date && h.weekScores?.length) : [];
            const nights = points.map(h => h.weekScores);
            const games = nights.flat();
            const pins = games.reduce((a,b) => a + b, 0);
            const valid = games.length <= player.games && pins <= player.pins &&
                (games.length !== player.games || pins === player.pins);
            roster.push({name:player.name, team:team.number, games:player.games, pins:player.pins,
                id:valid ? match?.playerKey : undefined, nights:valid ? nights : []});
        }
    }
    files.set("season-roster.json", JSON.stringify({season:active.key, date:sheet.league.date, roster}));
    const weeks = buildLeagueWeekHistory(snapshots);
    const seasons = new Map(index.seasons.map(s => [s.key, {...s, weeks:0}]));
    for (const week of weeks) {
        const key = week.seasonKey;
        if (!seasons.has(key)) seasons.set(key, {key, label:week.season, year:Number(key.slice(0,4)), seasonCode:key.slice(-1), weeks:0});
        const season = seasons.get(key);
        if (!season.weeks) season.firstDate = week.date;
        season.weeks++;
        season.lastDate = week.date;
    }
    index.seasons = [...seasons.values()].filter(s => s.weeks).sort((a,b) => a.firstDate.localeCompare(b.firstDate));
    const metadata = {generatedAt:sheet.generatedAt, qualifyingTeam:index.qualifyingTeam};
    files.set("player-history-index.json", JSON.stringify({...metadata, seasons:index.seasons, importedWeeks:weeks.length, players}));
    files.set("league-week-history.json", JSON.stringify({...metadata, version:2, slots, ...compactLeagueWeekHistory(weeks)}));
    return files;
}
