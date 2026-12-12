const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-source.cjs');
const {buildSandbaggerRows, latestSandbaggerSnapshots} = load('src/data/league/sandbagger.ts');
const player = (name, games, pins, scores = [], raw = scores.map(String)) => ({
 name, games, pins, weekScores: scores, weekScoresRaw: raw, apiPlayerId: name, teamName: 'Team'
});
const sheet = (week, players, season = 'Fall') => ({status:'ready',league:{week,season},teams:[{players}],substitutes:[]});

test('sandbagger rankings use exact scratch totals, retain declines and include unranked bowlers', () => {
 const current = sheet(8, [player('Up',12,1980),player('Down',12,2040),player('Short',6,900),player('Missing',12,2100)]);
 const rows = buildSandbaggerRows(current.teams[0].players,current,[
  sheet(2,[player('Up',6,840),player('Down',6,1080)]),
  sheet(3,[player('Missing',6,900)],'Other season')
 ]);
 assert.deepEqual(rows.map(r=>[r.player.name,r.firstAverage,r.laterAverage,r.difference]),[
  ['Up',140,190,50],['Down',180,160,-20],['Missing',null,null,null],['Short',150,null,null]
 ]);
});

test('partial week crossing is exact only with verified scratch scores; missing weeks are not estimated', () => {
 const current = sheet(8,[player('Cross',10,1700),player('Absent',10,1700),player('Gap',10,1700)]);
 const history = [sheet(3,[player('Cross',7,1120,[140,160,180]),player('Absent',7,1120,[140,160,180],['a140','160','180']),player('Gap',9,1500,[140,160,180])])];
 const rows = buildSandbaggerRows(current.teams[0].players,current,history);
 assert.equal(rows[0].player.name,'Cross');
 assert.equal(rows[0].firstAverage,940/6);
 assert.equal(rows[0].laterAverage,190);
 assert.equal(rows[1].difference,null);
 assert.equal(rows[2].difference,null);
});

test('snapshot selection uses the latest revision for each earlier week in this season', () => {
 const entry = (week,revision,season='Fall',json='fall/week-02.json')=>({week,revision,season,json});
 assert.deepEqual(latestSandbaggerSnapshots([entry(2,1),entry(2,2),entry(3,1),entry(4,1),entry(1,1,'Other'),entry(1,1,'Fall','../bad.json')],'Fall',4).map(s=>[s.week,s.revision]),[[2,2],[3,1]]);
});
