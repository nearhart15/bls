const test = require("node:test");
const assert = require("node:assert/strict");
const sheet = require("../public/data/beer-league-history/fall-winter-2026-27/week-14.json");
const archive = import("../scripts/combined-history.mjs");

test("both charts agree with the final sheet for each Pins Go Boom regular", async () => {
    const files = (await archive).combinedHistory(undefined, sheet);
    const index = JSON.parse(files.get("player-history-index.json"));
    const league = JSON.parse(files.get("league-week-history.json"));
    assert.equal(new Set(index.players.map(p => p.historyFile)).size, index.players.length);
    for (const row of sheet.teams.find(t => t.number === 18).players) {
        const entry = index.players.find(p => p.name === row.name);
        const id = league.players.indexOf(entry.playerKey);
        const profile = JSON.parse(files.get("players/" + entry.historyFile));
        const points = profile.history.filter(p => p.seasonKey === "2026-f");
        const games = points.flatMap(p => p.weekScores);
        assert.equal(games.length, row.games, row.name);
        assert.equal(games.reduce((a,b) => a+b,0), row.pins, row.name);
        const studio = league.weeks.filter(([date]) => date >= "2026-09-03" && date <= "2026-12-10")
            .flatMap(([, , rows]) => rows.filter(r => r[0] === id).flatMap(r => r.slice(5)));
        assert.deepEqual(studio, games);
        if (entry.playerKey === "nickearhart") {
            assert.deepEqual(points.map(p => p.week), [1,2,3,4,5,8,9,10,12,14]);
            assert.deepEqual(points.at(-1).weekScores, [186,201,194]);
            assert.equal(points.at(-1).handicap, 16);
        }
    }
});

test("ignore absence credits, incomplete series, mismatched totals and impossible scores", async () => {
    const {scratchSeries} = await archive;
    for (const [weekScoresRaw,weekTotal] of [
        [["a192","a192","a192"],576], [["192","192"],384],
        [["111","123","124"],123], [["301","100","100"],501],
    ]) assert.equal(scratchSeries({weekScoresRaw,weekTotal}), null);
});

test("Week 14 restores all complete games plus two played games without a blind credit", async () => {
    const files = (await archive).combinedHistory(undefined, sheet);
    const {roster} = JSON.parse(files.get("season-roster.json"));
    assert.equal(roster.length, 186);
    assert.equal(roster.filter(p => p.pins > 5779).length + 1, 55);
    assert.equal(Math.max(...roster.map(p => p.pins)), 8249);
    const {Race} = require("./load-source.cjs")("src/pages/studio/play.tsx");
    const {createElement} = require("react");
    const {renderToStaticMarkup} = require("react-dom/server");
    const games = [{name:"Nick Earhart",id:"nickearhart",score:186,date:"2026-12-10"}];
    const render = data => renderToStaticMarkup(createElement(Race, {games, id:"nickearhart", roster:data}));
    const html = render({roster,date:"12/10/2026"});
    assert.match(html, /#55 Nick Earhart/);
    assert.match(html, /#1 Charles Garrison/);
    assert.match(render(undefined), /Missing games can change these ranks/);
    let checked = 0;
    for (const team of sheet.teams) for (const player of team.players) {
        const played = player.weekScoresRaw.filter(s => /^\d+$/.test(s)).map(Number);
        if (!played.length) continue;
        const r = roster.find(p => p.name === player.name && p.team === team.number);
        assert.deepEqual(r.nights.at(-1), played, player.name);
        const row = JSON.parse(files.get("players/" + r.id + ".json")).history.at(-1);
        assert.equal(row.date, "2026-12-10");
        assert.equal(row.weekSeries, played.length === 3 ? player.weekTotal : null);
        assert.equal(row.weekGames, played.length);
        checked += played.length;
    }
    assert.equal(checked, 404);
});

test("profile and benchmark inputs count the same series as the chart", async t => {
    const load = require("./load-source.cjs");
    const files = (await archive).combinedHistory(undefined, sheet);
    const current = JSON.parse(files.get("season-roster.json"));
    t.mock.method(load("src/data/league/beer-sheet.ts"),"beerSheetFetcher",async () => sheet);
    t.mock.method(load("src/data/league/sandbagger.ts"),"sandbaggerHistoryFetcher",async () => []);
    t.mock.method(load("src/data/player/api-player-history.ts"),"seasonRosterFetcher",async () => current);
    const {apiPlayerListFetcher} = load("src/data/player/api-player-data.ts");
    const players = await apiPlayerListFetcher();
    const stats = players.find(p => p.name === "Nick Earhart").apiStats;
    assert.deepEqual([stats.verifiedGames,stats.seriesCount,stats.averageSeries,stats.known200Games], [30,10,577.9,10]);
    const reema = players.find(p => p.name === "Reema Gandhi").apiStats;
    assert.equal(reema.latestSeries, null);
    assert.equal(reema.latestTotal, 199);
    assert.equal(reema.latestAverage, 99.5);
    assert.equal(reema.verifiedGames, 17);
    assert.equal(reema.seriesCount, 5);
});

test("partial nights keep their played slots and credited handicap without manufacturing a series",async()=>{
    const files=(await archive).combinedHistory(undefined, sheet);
    const data=JSON.parse(files.get("league-week-history.json"));
    const {expandHistoricalLeagueHistory}=require("./load-source.cjs")("src/data/player/api-player-history.ts");
    const weeks=expandHistoricalLeagueHistory(data).weeks;
    for(const [id,date,slots,scores,handicap] of [
        ["kyleoneal","2026-09-24",[2,3],[248,200],12],
        ["tygoulding","2026-11-12",[2,3],[202,158],46],
        ["drewhaas","2026-09-24",[1],[191],28],
        ["bensmith","2026-11-12",[1,2],[111,109],100],
        ["reemagandhi","2026-12-10",[1,2],[104,95],100],
    ]){
        const row=weeks.find(w=>w.date===date).bowlers.find(p=>p.playerKey===id);
        assert.deepEqual(row.slots,slots);
        assert.deepEqual(row.weekScores,scores);
        assert.equal(row.handicap,handicap);
        assert.equal(row.weekSeries,null);
    }
    const sean=JSON.parse(files.get("players/seanroe.json")).history.find(h=>h.date==="2026-11-19");
    assert.deepEqual(sean.weekScores,[195,254,169]);
    assert.equal(sean.weekSeries,618);
    for(const id of ["raynrath","majorrath","isaiahwarner","tinanguyen","danvonfeldt"]){
        const player=JSON.parse(files.get("players/"+id+".json"));
        assert.ok(player.history.some(h=>h.seasonKey==="2026-f"&&h.weekGames>0));
    }
});

test("winter and summer sheets retain the roster after rollover", async () => {
    const {combinedHistory} = await archive;
    for (const [name,date,key] of [["Beer Winter 2027","01/07/2027","2026-f"],["Beer Summer 2027","05/06/2027","2027-u"]]) {
        const next = {...sheet,league:{...sheet.league,name,date,week:1}};
        const files = combinedHistory(undefined,next);
        const current = JSON.parse(files.get("season-roster.json"));
        assert.equal(current.season,key);
        assert.equal(current.roster.length,186);
        const nick = JSON.parse(files.get("players/nickearhart.json")).history.at(-1);
        assert.equal(nick.seasonKey,key);
        assert.equal(nick.date, name.includes("Winter") ? "2027-01-07" : "2027-05-06");
        if (key==="2027-u") assert.ok(current.roster.every(row=>row.nights.length <= 1));
    }
});
