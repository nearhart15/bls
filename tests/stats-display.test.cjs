const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-source.cjs');
const {observedResults, sheetScores} = load('src/data/player/api-player-data.ts');
const {buildApiPlayerProgress, summarizeApiPlayerHistory} = load('src/data/player/api-player-timeframe.ts');
const row = (...rolls) => ({name:'Test Bowler',weekScoresRaw:rolls.map(String),weekScores:rolls.map(v=>parseInt(String(v).replace(/^a/,'')))});
const sheet = (week,...players) => ({league:{week},teams:[{number:18,players}]});
test('only dated scores set a filtered high, even if a season record repeats during an absence',()=>{
    const points=[
        {date:'2026-09-03',highGame:300,weekScores:[]},
        {date:'2026-09-10',highGame:300,weekScores:[175,209,215]},
    ];
    assert.deepEqual(buildApiPlayerProgress(points,'highGame').map(x=>x.value),[null,215]);
    assert.equal(summarizeApiPlayerHistory(points).highGame,215);
});
test('weekly totals skip absence credits, repeated weeks and ambiguous names',()=>{
    const match=sheet(1,row(200,220,210));
    const snapshots=[match,match,sheet(2,row('a200',150,220)),sheet(3,row(300),row(290))];
    const player={name:'Test Bowler',games:8,pins:1560};
    assert.deepEqual(observedResults(player,18,snapshots),{scores:[200,220,210,150,220],series:[630]});
    assert.deepEqual(observedResults(player,19,snapshots).scores,[]);
    assert.deepEqual(observedResults({...player,games:3},18,snapshots).scores,[]);
});

test('substitute subtotals and missing weeks cannot count as bowled games',()=>{
    assert.deepEqual(sheetScores(row(161,147,308,408)),[161,147]);
    assert.deepEqual(sheetScores({...row(87,176,394),pins:176}),[]);
    assert.deepEqual(sheetScores(row(0)),[]);
    assert.deepEqual(sheetScores({...row(0),weekTotal:0}),[0]);
    assert.deepEqual(sheetScores(row(0,200,100)),[0,200,100]);
});
