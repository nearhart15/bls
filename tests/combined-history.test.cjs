const test = require("node:test");
const assert = require("node:assert/strict");
const sheet = require("../public/data/beer-league-history/fall-winter-2026-27/week-14.json");
const archive = import("../scripts/combined-history.mjs");

test("both charts agree with the final sheet for each Pins Go Boom regular", async () => {
    const files = (await archive).combinedHistory();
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
