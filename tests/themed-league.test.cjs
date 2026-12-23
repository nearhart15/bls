const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const {createRoot} = require('react-dom/client');
const {MemoryRouter} = require('react-router');
const moment = require('moment');
const {createTestDom} = require('./dom-fixture.cjs');
const load = require('./load-source.cjs');
const theme = load('src/pages/components/theme.tsx');
const cache = load('src/pages/components/cache/data-loader.tsx');
const TeamMatchNight = load('src/pages/components/league/team-match-night.tsx').default;
const LeagueStandings = load('src/pages/components/league/league-standings.tsx').default;
const {TrackedLeagueTeam} = load('src/data/league/league-team-details.ts');
const {LeagueDetails} = load('src/data/league/league-details.ts');
const {LeagueMatchup, LeagueTeamScore, OpponentTeam, OpponentTeamScore} = load('src/data/league/league-matchup.ts');

function fixture(t, design) {
    t.mock.method(theme, 'useDesign', () => design);
    const {dom, restoreDom} = createTestDom({url: 'https://example.test', pretendToBeVisual: true});
    const container = dom.window.document.getElementById('root');
    const root = createRoot(container);
    t.after(async () => {
        await React.act(async () => root.unmount());
        restoreDom();
    });
    const render = (component, props) => React.act(async () => {
        root.render(React.createElement(MemoryRouter, null, React.createElement(component, props)));
    });
    return {render, container};
}

function sheetData() {
    const home = {
        name: 'Pins Go Boom!', number: 18, place: 2, division: 'North', won: 32, lost: 20,
        average: 716, handicap: 110, scratchPins: 26805, highScratchGame: 814, highScratchSeries: 2327, highHandicapSeries: 2845
    };
    const player = {name: 'Nick Earhart', games: 27, average: 192, handicap: 16, highGame: 240, highSeries: 625};
    return {
        league: {name: 'Beer Fall', date: '12/03/2026'},
        standings: [home, {...home, number: 1, name: 'Bourbon', place: 1, highHandicapSeries: 2800}],
        teams: [{...home, players: [player]}]
    };
}

test('league sheet keeps the selected team visible and updates comparisons and rosters by division', async t => {
    const {render, container} = fixture(t, 'league-sheet');
    const {standings, teams, league} = sheetData();
    for (let number = 3; number <= 10; number++) {
        standings.push({...standings[0], number, place: number, name: 'Team ' + number, won: 32 - number});
    }
    standings.push({...standings[0], number: 20, name: 'Hookers & Bowl', division: 'South', place: 1});
    await render(LeagueStandings, {standings, teams, sheetDate: league.date, renderPlayerName: (_, player) => player.name});
    const rows = () => container.querySelectorAll('.bb-division-table tbody tr');
    const query = selector => container.querySelector(selector);
    const click = selector => React.act(async () => query(selector).click());
    assert.equal(rows().length, 8);
    assert.equal(query('.bb-division-table').closest('[role="region"]').tabIndex, 0);
    assert.equal(query('.bb-division-table thead tr').cells.length, 8);
    assert.equal(rows()[0].querySelector('button').textContent, 'Bourbon');
    assert.equal(query('.bb-selected button[aria-pressed="true"]').textContent, 'Pins Go Boom!');
    assert.match(query('.bb-division-controls h2').textContent, /Level on points with Bourbon/);
    assert.match(query('.bb-sheet-roster tbody').textContent, /Nick Earhart/);
    assert.equal(query('.bb-division-compare a').getAttribute('href'), '/team/compare?source=api&a=18&b=1&sheet=12%2F03%2F2026');
    await click('.bb-division-foot button');
    assert.equal(rows().length, 10);
    await click('.bb-division-table tbody tr:last-child button');
    assert.equal(query('select[aria-label="Team"]').value, '10');
    assert.equal(query('.bb-sheet-roster'), null);
    await click('.bb-division-foot button');
    assert.equal(rows().length, 9);
    assert.equal(query('.bb-selected button').textContent, 'Team 10');
    const select = query('select[aria-label="Division"]');
    await React.act(async () => {
        select.value = '1';
        select.dispatchEvent(new select.ownerDocument.defaultView.Event('change', {bubbles: true}));
    });
    assert.equal(query('select[aria-label="Team"]').value, '20');
    assert.equal(rows().length, 1);
    assert.equal(query('.bb-division-compare'), null);
});

test('clubhouse combines a matching published sheet with recorded game results and rejects an unrelated sheet', async t => {
    const {render, container} = fixture(t, 'clubhouse');
    const data = sheetData();
    t.mock.method(cache, 'useCachedFetcher', () => ({data}));
    const match = Object.assign(new LeagueMatchup(), {
        week: 13, scheduledDate: moment('2026-12-03'), bowlDate: moment('2026-12-03'),
        scores: new LeagueTeamScore(), pointsWonLost: [1, 3],
        opponent: Object.assign(new OpponentTeam(), {teamId: 'other', scores: new OpponentTeamScore()})
    });
    match.scores.games = [780, 790, 692].map((hdcpScore, i) => ({hdcpScore, pointsWon: i === 0 ? 1 : 0}));
    match.opponent.scores.games = [775, 817, 857].map((hdcpScore, i) => ({hdcpScore, pointsWon: i === 0 ? 0 : 1}));
    Object.assign(match.scores.series, {hdcpScore: 2262, pointsWon: 0});
    Object.assign(match.opponent.scores.series, {hdcpScore: 2449, pointsWon: 1});
    const team = Object.assign(new TrackedLeagueTeam(), {
        id: 'a', number: 18, name: 'Pins Go Boom!', matchups: [match], currentRank: 'PENDING', pointsWonLost: [33, 19]
    });
    const league = Object.assign(new LeagueDetails(), {
        id: 'fall-2026', teams: [team], otherTeams: [{id: 'other', number: 3, name: 'Pintourage'}]
    });
    const props = {team, league, leagueOngoing: true};
    await render(TeamMatchNight, props);
    const stats = () => [...container.querySelectorAll('.bb-team-stats dd')].map(cell => cell.textContent);
    const query = selector => container.querySelector(selector);
    assert.deepEqual(stats(), ['#2', '32–20', '716', '2,327']);
    assert.match(query('.bb-match-source').textContent, /A\.B\.C\. league sheet · Dec 3, 2026/);
    assert.equal(container.querySelectorAll('.bb-match-games strong').length, 4);
    assert.match(query('.night-stage').textContent,/Game 1 won by 5 pins/);
    assert.doesNotMatch(query('.bb-match-games').textContent,/won by 5 pins/);
    assert.ok(query('.bb-match-games .bb-playback[aria-label="Match Recap"]'));
    assert.doesNotMatch(query('.bb-match-games').textContent, /Big screen/i);
    assert.equal(query('.bb-division-highlight strong').textContent, '2,845');
    assert.equal(query('.bb-sheet-roster tbody a').getAttribute('href'), '/player/api-18-nick-earhart-0');
    data.league.date = '12/03/2025';
    match.opponent.absent = true;
    await render(TeamMatchNight, props);
    assert.equal(query('.bb-sheet-roster'), null);
    assert.equal(query('.bb-match-games'), null);
    assert.match(query('.bb-match-source').textContent, /BinBin/);
    assert.equal(stats()[1], '33–19');
});
