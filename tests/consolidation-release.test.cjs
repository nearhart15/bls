const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-source.cjs');
const {competitionRanks} = load('src/data/player/ranking.ts');
const {sheetPeriod, latestSnapshots} = load('src/data/league/sheet-period.ts');
const {linkedPlayers} = load('src/data/player/player-teams.ts');
const {mergeRecordedNights} = load('src/pages/components/player/use-recent-series.ts');

test('equal averages share sixth place and the next bowler is ninth', () => {
    assert.deepEqual(competitionRanks([230,220,215,208,206,205,205,205,200], n => n), [1,2,3,4,5,6,6,6,9]);
});

test('weekly corrections preserve a restarted winter week in the same season', () => {
    const fall = {season:'2026-27', date:'2026-09-03', week:1, revision:1, json:'fall/week-1.json'};
    const winter = {...fall, date:'2027-01-07', revision:2, json:'fall/week-1-r2.json'};
    const corrected = {...winter, revision:3, json:'fall/week-1-r3.json'};
    assert.deepEqual(latestSnapshots([fall,corrected,winter]), [fall,corrected]);
    assert.equal(sheetPeriod(fall).key, sheetPeriod(winter).key);
    assert.equal(sheetPeriod({date:'2/29/2027'}), null);
});

test('short names link reciprocally only when unique across rosters', () => {
    const player = (id,name,teams) => ({id,name,appearanceSlices:teams.map(teamName =>
        ({teamName,leagueId:'league',teamId:teamName,season:'2026'}))});
    const frame = [player('f','Luke W.', ['A','B'])];
    const api = [player('a','Luke White',['A'])];
    assert.equal(linkedPlayers(frame, api).byApi.get('a'),'f');
    assert.equal(linkedPlayers(frame, [...api,player('b','Luke Wong',['A'])]).byFrame.size,0);
    assert.equal(linkedPlayers(frame, [...api,player('b','Luke Wong',['B'])]).byFrame.size,0);
});

test('verified nights fill gaps without duplicating or replacing the current night', () => {
    const current = {week:3,date:'2026-09-17',scores:[180,181,182]};
    const league = {date:current.date,name:'Fall'};
    const point = {week:2, date:'2026-09-10',seasonKey:sheetPeriod(league).key,weekScores:[200,201,202]};
    const nights = mergeRecordedNights([current], [point,point,{...point,date:current.date}],league);
    assert.deepEqual(nights,[current,{week:2,date:point.date,scores:point.weekScores}]);
});

test('concurrent consumers share a single catalogue request and one sheet archive request', async t => {
    const requests = [];
    t.mock.method(load('src/data/utils/fetch-json.ts'),'fetchJson',async url => {
        requests.push(url);
        return url.endsWith('leagues.json') ? {'seasons-leagues':[]} : {sheets:[]};
    });
    const {leagueInfoListFetcher} = load('src/data/league/league-api.ts');
    const {sandbaggerHistoryFetcher} = load('src/data/league/sandbagger.ts');
    const sheet = {league:{season:'2026',week:3}};
    await Promise.all([leagueInfoListFetcher(),leagueInfoListFetcher(),leagueInfoListFetcher(),
        sandbaggerHistoryFetcher(sheet),sandbaggerHistoryFetcher(sheet)]);
    assert.equal(requests.length,2);
    assert.equal(new Set(requests).size,2);
});
