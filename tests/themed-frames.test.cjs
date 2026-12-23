const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const {act} = React;
const {createRoot} = require('react-dom/client');
const {createTestDom} = require('./dom-fixture.cjs');
const load = require('./load-source.cjs');
const {convertScore} = load('src/data/utils/bowling-input.ts');
const {buildFrames, accumulateFrameScores} = load('src/data/league/frame-scoring.ts');
const {TeamPlayerGameScore} = load('src/data/league/league-matchup.ts');
const {FrameStrip} = load('src/pages/components/league/frame-data.tsx');
const {PlayerFrameHistory} = load('src/pages/components/player/player-detail.tsx');

function game(raw) {
    const score = new TeamPlayerGameScore();
    score.frames = buildFrames(convertScore(raw));
    score.scratchScore = accumulateFrameScores(score.frames);
    return score;
}

async function render(t, component, props) {
    const {dom, restoreDom} = createTestDom({url: 'https://example.test', pretendToBeVisual: true});
    const container = dom.window.document.getElementById('root');
    const root = createRoot(container);
    t.after(async () => {
        await act(async () => root.unmount());
        restoreDom();
    });
    await act(async () => root.render(React.createElement(component, props)));
    return container;
}

test('matchup frames announce running scores and bonus balls and keep the frame events interactive', async t => {
    const frames = game('XXXX81X9/X9/XX5').frames;
    const onClick = t.mock.fn();
    const container = await render(t, FrameStrip, {
        frames,
        eventFor: frame => frame.number === 3 ? {description: 'Turkey', style: {}, onClick} : undefined,
    });
    const cells = container.querySelectorAll('.bb-frame-cell');
    assert.equal(cells.length, 10);
    assert.equal(cells[2].tagName, 'BUTTON');
    assert.equal(cells[2].getAttribute('aria-label'), 'Frame 3, Strike, running score 88, Turkey');
    await act(async () => cells[2].click());
    assert.equal(onClick.mock.callCount(), 1);
    assert.equal(cells[6].getAttribute('aria-label'), 'Frame 7, 9, Spare, running score 156');
    assert.equal(cells[9].getAttribute('aria-label'), 'Frame 10, Strike, Strike, 5, running score 221');
    assert.equal(cells[9].querySelector('.bb-frame-marks').textContent, 'XX5');
});

test('the player scorecard switches sessions and games without filling in unavailable frames', async t => {
    const games = ['XXXX81X9/X9/XX5', 'X9/9/X9/8/X9-8/X8/', '9-9/9-8S1X9/9/X8S19-'].map(game);
    const absent = Object.assign(new TeamPlayerGameScore(), {blind: true});
    const sessions = [
        {date: '2026-09-20', leagueName: 'Sunday', week: 3, teamName: 'Team A', games,
            stats: {gameStats: {average: 548 / 3, max: 221}, seriesStats: {count: 1}, pinfall: 548}},
        {date: '2026-09-13', leagueName: 'Sunday', week: 2, games: [absent]},
        {date: '2026-09-06', leagueName: 'Sunday', week: 1, games: [absent, games[1], new TeamPlayerGameScore()],
            stats: {gameStats: {average: 185, max: 185}, seriesStats: {count: 0}, pinfall: 185}},
    ];
    const container = await render(t, PlayerFrameHistory, {sessions});
    const select = container.querySelector('select');
    assert.equal(select.options.length, 2);
    assert.match(select.options[0].text, /Sep 20, 2026 · Sunday · Week 3 · Team A/);
    assert.equal(container.querySelectorAll('.bb-frame-cell').length, 10);
    assert.match(container.querySelector('.bb-frame-summary').textContent, /Series 548/);
    const buttons = () => container.querySelectorAll('.bb-game-picker button, .night-plot button');
    await act(async () => container.querySelector('.bb-frame-controls button').click());
    assert.equal(buttons()[1].getAttribute('aria-pressed'), 'true');
    await act(async () => buttons()[2].click());
    assert.equal(buttons()[2].getAttribute('aria-pressed'), 'true');
    const split = container.querySelector('.bb-frame-game[data-selected="true"] [data-mark="S"]');
    assert.equal(split.textContent, '8');
    assert.match(split.closest('.bb-frame-cell').getAttribute('aria-label'), /8 split/);
    await act(async () => {
        select.value = '1';
        select.dispatchEvent(new select.ownerDocument.defaultView.Event('change', {bubbles: true}));
    });
    assert.equal(container.querySelectorAll('.bb-frame-cell').length, 10);
    assert.match(container.querySelector('.bb-frame-summary').textContent, /Pins bowled 185/);
    assert.ok(buttons()[0].disabled && buttons()[2].disabled);
    assert.equal(container.querySelector('.bb-frame-controls button'), null);
    assert.match(buttons()[0].textContent, /Absent/);
    assert.equal(buttons()[1].getAttribute('aria-pressed'), 'true');
});

test('BinBin score-only nights remain selectable without inventing frames or counting empty slots', async t => {
    const games = [150, 192, 237].map(scratchScore => Object.assign(new TeamPlayerGameScore(), {scratchScore}));
    const sessions = [
        {date: '2025-09-11', games: [new TeamPlayerGameScore()]},
        {date: '2025-09-04', leagueName: 'Fall', week: 1, games,
            stats: {gameStats: {average: 193, max: 237}, seriesStats: {count: 1}, pinfall: 579}},
    ];
    const container = await render(t, PlayerFrameHistory, {sessions});
    assert.equal(container.querySelectorAll('option').length, 1);
    assert.match(container.querySelector('option').text, /Week 1 · Scores only/);
    assert.match(container.querySelector('.bb-frame-summary').textContent, /Frame details unavailable.*Series 579/);
    assert.equal(container.querySelectorAll('.bb-frame-cell').length, 0);
    await act(async () => container.querySelector('.bb-frame-controls button').click());
    assert.equal(container.querySelector('.night-plot button[aria-pressed="true"]').textContent,'192');
    assert.equal(container.querySelector('.bb-frame-heading').textContent,'Game 2');
});

test('season highlights advance on Play, cycle, pause and respect manual navigation', async t => {
    const {Gallery} = load('src/pages/night.tsx');
    t.mock.timers.enable({apis: ['setInterval']});
    const cards = ['Best game', 'High series', 'Season average'].map(label =>
        ({label, value: '200', caption: 'BinBin', go() {}}));
    const container = await render(t, Gallery, {cards});
    const selected = () => container.querySelector('[aria-pressed=true]').getAttribute('aria-label');
    const play = container.querySelector('.night-play');
    const tick = (ms = 3000) => act(async () => { t.mock.timers.tick(ms); });
    await tick();
    assert.equal(selected(), 'Best game');
    await act(async () => play.click());
    assert.equal(selected(), 'High series');
    assert.equal(play.textContent, 'Pause');
    assert.equal(container.querySelector('.night-gallery i span').style.animationDuration, '3000ms');
    await tick(2999);
    assert.equal(selected(), 'High series');
    await tick(1);
    assert.equal(selected(), 'Season average');
    await act(async () => play.click());
    assert.equal(container.querySelector('.night-gallery i span'), null);
    await tick();
    assert.equal(selected(), 'Season average');
    await act(async () => play.click());
    assert.equal(selected(), 'Best game');
    await act(async () => container.querySelector('[aria-label="High series"]').click());
    await tick();
    assert.equal(play.textContent, 'Play');
    assert.equal(selected(), 'High series');
});
