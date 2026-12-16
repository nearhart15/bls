const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-source.cjs');
const model = load('src/data/league/league-matchup.ts');
const {decorateLeagueDetails} = load('src/data/league/league-calculators.ts');
const {createGameTableData} = load('src/pages/components/league/league-team-roster-data.ts');
const {convertScore} = load('src/data/utils/bowling-input.ts');
const {scorePracticeFrames} = load('src/data/practice/practice-frames.ts');
const {accumulateFrameScores,buildFrames} = load('src/data/league/frame-scoring.ts');
const {apiPlayerId,canonicalPlayerId} = load('src/data/player/api-identity.ts');
const {sheetSeasonKey,pointsForApiPlayerTimeframe} = load('src/data/player/api-player-timeframe.ts');
const api = load('src/data/league/league-api.ts');
const moment = require('moment');

function fixture(scores) {
    const games = scores.map(value => Object.assign(new model.TeamPlayerGameScore(),
        typeof value === 'number' ? {scratchScore:value} : value));
    const player = Object.assign(new model.LeagueTeamPlayerScore(),{player:'p',enteringAverage:160,games});
    const matchup = Object.assign(new model.LeagueMatchup(),{week:1,bowlDate:moment('2026-10-01'),
        scores:Object.assign(new model.LeagueTeamScore(),{playerScores:[player]})});
    const team = {id:'t',name:'Team',roster:[{id:'p',status:'REGULAR'}],matchups:[matchup]};
    const scoringRules = {lineup:1,handicap:{type:'NONE'},blindPenalty:{allowed:true,defaultPenalty:10},
        pointScoring:{matchupPointScoringRule:'PPG_PPS',ppgPpsMatchupPointScoringConfig:{
            pointsPerGame:1,pointsPerGameOnTie:0.5,pointsPerSeries:1,pointsPerSeriesOnTie:0.5}}};
    return {id:'league',teams:[team],leagueAccolades:[],scoringRules,bowlingDays:{gamesPerWeek:games.length}};
}
function mockLeague(t,league) {
    t.mock.method(load('src/data/player/player-api.ts'),'playerListFetcher',async()=>({players:[]}));
    t.mock.method(api,'leagueInfoListFetcher',async()=>({seasons:[{season:'2026',leagues:[
        {id:'league',name:'League',dataLoc:'league.json',hasData:()=>true}]}]}));
    t.mock.method(api,'leagueDetailsFetcher',async()=>league);
}
test('practice and converter score fill balls identically and require a fresh rack',()=>{
    for(const [mark,expected] of [['9/7S',17],['XX7S',27],['10',1],['-/X',20],['X-/',20],['XX7',27],['XXX',30]]){
        const marks=[...Array(9).fill('--'),mark];
        assert.equal(scorePracticeFrames(marks).score,expected);
        assert.equal(accumulateFrameScores(buildFrames(convertScore(marks.join('')))),expected);
    }
    for(const mark of ['-X','X-X','FX','0X']) assert.throws(()=>scorePracticeFrames([...Array(9).fill('--'),mark]));
});
test('partial games preserve team credits and only real scores enter player averages and ratings',async t=>{
    const league=decorateLeagueDetails(fixture([{blind:true},202,158]));
    const team=league.teams[0];
    const row=createGameTableData(team,'p')[0];
    assert.equal(row.average,180);
    assert.deepEqual(row.games,[null,202,158]);
    assert.equal(team.matchups[0].scores.series.effectiveScratchScore,510);
    assert.equal(createGameTableData(decorateLeagueDetails(fixture([{vacant:true},110,165])).teams[0],'p')[0].average,137.5);
    const missing=decorateLeagueDetails(fixture([{},0,200]));
    mockLeague(t,missing);
    const [p]=await load('src/data/player/player-aggregate.ts').buildFullPlayerList();
    assert.equal(p.games,2);
    assert.equal(p.ratingGameCount,2);
    assert.equal(p.ratingDelta,-60);
    assert.deepEqual(createGameTableData(missing.teams[0],'p')[0].games,[null,0,200]);
    assert.equal(createGameTableData(decorateLeagueDetails(fixture([{},{}])).teams[0],'p').length,0);
});
test('league and player series awards agree for all complete lengths',()=>{
    for(const count of [2,3,4]){
        const league=decorateLeagueDetails(fixture(Array(count).fill(180)));
        const personal=league.teams[0].roster[0].playerStats.bestSeriesOverAverage;
        assert.equal(personal.howMuch,count*20);
        assert.equal(personal.description,[count*180,'-',count*160,'=',count*20].join(' '));
        assert.equal(league.leagueAccolades.find(a=>a.type==='IND-SERIES-OVER-AVERAGE').howMuch,personal.howMuch);
    }
    const partial=decorateLeagueDetails(fixture([300,300,{}]));
    assert.equal(partial.teams[0].roster[0].playerStats.bestSeriesOverAverage,undefined);
});
test('one bad card excludes the matchup and reports the omission in list and profile',async t=>{
    const league=fixture([100,150,180]);
    const match=league.teams[0].matchups[0];
    match.scores.playerScores.push({games:[{inFrames:[['X']]}]});
    api.quarantineInvalidFrames(league);
    assert.equal(match.resultsUnavailable,true);
    assert.equal(match.scores,undefined);
    assert.match(league.warnings[0],/Team.*week 1/);
    mockLeague(t,league);
    const stats=load('src/data/player/player-aggregate.ts');
    assert.deepEqual((await stats.buildFullPlayerList()).warnings,league.warnings);
    assert.deepEqual((await stats.aggregatePlayerData('p')).warnings,league.warnings);
});
test('reordered players and subs retain IDs while team transfers and namesakes stay separate',()=>{
    for(const team of [1,null]){
        assert.equal(apiPlayerId(team,'Amy Lee',1),apiPlayerId(team,'Amy Lee',7));
        assert.equal(canonicalPlayerId('api-'+(team??'sub')+'-amy-lee-7'),apiPlayerId(team,'Amy Lee',0));
    }
    assert.notEqual(apiPlayerId(1,'Amy',1),apiPlayerId(2,'Amy',1));
    const rows=[{name:'Amy'},{name:'Amy'}];
    assert.notEqual(apiPlayerId(1,'Amy',0,rows),apiPlayerId(1,'Amy',1,rows));
    assert.match(apiPlayerId(1,'Amy',0,rows),/^api-unresolved-/);
    assert.notEqual(apiPlayerId(1,'Amy',0,rows),canonicalPlayerId('api-1-amy-0'));
});
test('the sheet season is independent of the most recent appearance',()=>{
    const old=[{seasonKey:'2025-f',date:'2025-09-01',week:1}];
    const season=sheetSeasonKey({name:'Beer Fall 2026',date:'12/03/2026'});
    assert.equal(season,'2026-f');
    assert.equal(sheetSeasonKey({name:'Winter',date:'2027-02-03'}),season);
    assert.equal(sheetSeasonKey({name:'Summer',date:'2026-05-03'}),'2026-u');
    assert.deepEqual(pointsForApiPlayerTimeframe(old,'this-season',season),[]);
    assert.deepEqual(pointsForApiPlayerTimeframe(old,'this-season',null),[]);
});
