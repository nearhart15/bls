const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-source.cjs');
const {sheetScores} = load('src/data/player/api-player-data.ts');
const {recentSeries} = load('src/pages/components/player/use-recent-series.ts');

test('team credits and invalid scores do not appear as games bowled', () => {
    assert.deepEqual(sheetScores({
        weekScores: [192, 100, 120, null, 0, 300, 301],
        weekScoresRaw: [' a192', 'V100', '120*', '', '0', '300', '301']
    }), ['Absent', 'Vacant', 'Adjusted', null, 0, 300, null]);
});

test('the dashboard shows the most recent complete scratch series for the same team, name and season', () => {
    const player = {
        name: 'Sam Jones',
        apiStats: {
            sheet: {league: {week: 8, date: '10/22/2026', season: 'Fall'}, teamNumber: 4},
            latestSlots: ['Absent', 'Absent', 'Absent']
        }
    };
    const row = {name: 'SAM JONES', weekScores: [0, 168, 191]};
    const sheet = (week, players = [row], number = 4, season = 'Fall') => ({
        league: {week, date: '10/' + week + '/2026', season}, teams: [{number, players}]
    });
    const history = [
        sheet(1), sheet(5, [row, row]), sheet(4), sheet(7, [row], 2),
        sheet(6, [{...row, weekScoresRaw: ['0', 'a168', '191']}]),
        sheet(7, [row], 4, 'Spring'), sheet(3), sheet(2), sheet(8), sheet(9)
    ];
    const past = recentSeries(player, history);
    assert.deepEqual(past.map(item => item.week), [4, 3, 2]);
    assert.deepEqual(past[0], {week: 4, date: '2026-10-04', scores: [0, 168, 191]});
    player.apiStats.latestSlots = [212, 190, 200];
    assert.deepEqual(recentSeries(player, history).map(item => item.week), [8, 4, 3]);
    assert.deepEqual(recentSeries(player, []), [{week: 8, date: '2026-10-22', scores: [212, 190, 200]}]);
});

test("shared nights include verified recaps and exclude other seasons",()=>{
    const {mergeRecordedNights}=load("src/pages/components/player/use-recent-series.ts");
    const point={week:1, date:"2026-09-03",seasonKey:"2026-f",weekScores:[120,130,140]};
    const rows=mergeRecordedNights([], [point,point,{...point,seasonKey:"2026-u",date:"2026-08-20"}],
        {name:"Beer Fall 2026",date:"12/10/2026"});
    assert.deepEqual(rows,[{week:1,date:point.date,scores:point.weekScores}]);
});
