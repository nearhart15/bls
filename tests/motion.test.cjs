const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const {createRoot} = require('react-dom/client');
const {MemoryRouter} = require('react-router');
const {createTestDom} = require('./dom-fixture.cjs');
const load = require('./load-source.cjs');
const api = load('src/data/league/league-api.ts');
const TodaysLanes = load('src/pages/components/home/todays-lanes.tsx').default;
const {useMotion} = load('src/pages/components/motion.ts');

function fixture(t) {
    const {dom, restoreDom} = createTestDom({url: 'https://example.test'});
    const root = createRoot(document.getElementById('root'));
    t.after(async () => {
        await React.act(async () => root.unmount());
        restoreDom();
    });
    return {root, dom};
}

test('lane lights follow the night, team and normalized pair across remounts', async t => {
    const {root} = fixture(t);
    document.documentElement.dataset.motion = 'System';
    const today = new Date().toLocaleDateString('sv-SE');
    const teams = [];
    t.mock.method(api, 'leagueInfoListFetcher', async () => ({
        seasons: [{leagues: [{id: 'league', hasData: () => true, ongoing: true}]}],
    }));
    t.mock.method(api, 'leagueDetailsFetcher', async () => ({teams, otherTeams: []}));
    function team(name, lanes) {
        return {id: name, name, matchups: [{scheduledDate: {format: () => today}, week: 4, lanes}]};
    }
    let key = 0;
    async function visit(expectedLights) {
        await React.act(async () => root.render(React.createElement(MemoryRouter, null,
            React.createElement(TodaysLanes, {key: ++key}))));
        assert.equal(document.querySelectorAll('.bls-lane-light').length, expectedLights);
        return [...document.querySelectorAll('.badge')].map(badge => badge.textContent);
    }
    teams.push(team('Pins Go Boom!', []));
    assert.deepEqual(await visit(0), []);
    teams[0].matchups[0].lanes = [1, 2];
    assert.deepEqual(await visit(1), ['01 – 02']);
    teams[0].matchups[0].lanes.reverse();
    assert.deepEqual(await visit(0), ['02 – 01']);
    teams[0].matchups[0].lanes = [7, 8];
    teams.push(team('Hookers & Bowl', [3, 4]));
    assert.deepEqual(await visit(2), ['07 – 08', '03 – 04']);
    assert.equal(document.querySelectorAll('a').length, 2);
    await visit(0);
    document.documentElement.dataset.motion = 'Reduced';
    teams[0].matchups[0].lanes = [5, 6];
    assert.deepEqual(await visit(0), ['05 – 06', '03 – 04']);
});

test('system tracks device changes and the motion choice survives blocked storage in memory', async t => {
    const {dom, root} = fixture(t);
    const media = new dom.window.EventTarget();
    window.matchMedia = () => media;
    Object.defineProperty(window, 'localStorage', {get() { throw Error('blocked'); }});
    function Control() {
        const {chooseMotion} = useMotion();
        return React.createElement('button', {onClick: () => chooseMotion('Off')});
    }
    await React.act(async () => root.render(React.createElement(Control)));
    const settings = document.documentElement.dataset;
    assert.equal(settings.motion, 'System');
    media.matches = true;
    media.dispatchEvent(new window.Event('change'));
    assert.equal(settings.motion, 'Reduced');
    await React.act(async () => document.querySelector('button').click());
    media.matches = false;
    media.dispatchEvent(new window.Event('change'));
    assert.equal(settings.motion, 'Off');
});

test('repeated scoreboard jumps open and focus the exact target and honor motion', t => {
    const {restoreDom} = createTestDom({url: 'https://example.test/#/league'});
    t.after(restoreDom);
    const {jumpToScoreboard} = load('src/pages/components/league/jump-to-scoreboard.ts');
    document.body.innerHTML = '<details open></details><details id="bls-current-week" tabindex="-1"><summary>Scoreboard</summary></details>';
    const board = document.getElementById('bls-current-week');
    for (const mode of ['System', 'System', 'Reduced', 'Off']) {
        document.documentElement.dataset.motion = mode;
        board.scrollIntoView = t.mock.fn();
        jumpToScoreboard();
        assert.equal(document.activeElement, board);
        assert.ok(board.open);
        assert.equal(document.querySelector('details').open, true);
        assert.deepEqual(board.scrollIntoView.mock.calls[0].arguments, [
            {behavior: mode === 'System' ? 'smooth' : 'instant', block: 'start'},
        ]);
        assert.equal(window.location.hash, '#/league');
    }
});

test('player scorecards keep all ten frames and fill balls without replay controls', async t => {
    const {root} = fixture(t);
    const {PlayerFrameHistory} = load('src/pages/components/player/player-detail.tsx');
    const {buildFrames, accumulateFrameScores} = load('src/data/league/frame-scoring.ts');
    const {convertScore} = load('src/data/utils/bowling-input.ts');
    const frames = buildFrames(convertScore('XXXXXXXXXXXX'));
    const scratchScore = accumulateFrameScores(frames);
    const sessions = [{
        date: '2026-09-20', leagueName: 'Sunday', games: [{frames, scratchScore}],
        stats: {gameStats: {average: 300, max: 300}, seriesStats: {count: 0}, pinfall: 300},
    }];
    await React.act(async () => root.render(React.createElement(PlayerFrameHistory, {sessions})));
    const cells = document.querySelectorAll('.bb-frame-cell');
    assert.equal(cells.length, 10);
    assert.match(cells[9].getAttribute('aria-label'), /Strike, Strike, Strike, running score 300/);
    assert.equal(document.querySelector('.bb-playback, [data-replay]'), null);
    assert.doesNotMatch(document.body.textContent, /Frame Replay/);
});

test('pair bars share a scale, reverse, distinguish ties, and never fill unknown values', () => {
    const {renderToStaticMarkup} = require('react-dom/server');
    const {PairBars} = load('src/pages/components/comparison/comparison-ui.tsx');
    const render = (a, b, lower = false) => renderToStaticMarkup(React.createElement(PairBars, {a, b, lower}));
    assert.match(render(50, 100), /scaleX\(0.5\).*scaleX\(1\).*A − B -50/);
    assert.match(render(100, 50, true), /scaleX\(1\).*scaleX\(0.5\).*A − B \+50.*Lower/);
    assert.match(render(0, 0), /Tie/);
    assert.doesNotMatch(render(null, 0), /scaleX/);
});

test('scroll artwork eases in both directions, settles and skips offscreen work', t => {
    fixture(t);
    const {followScroll} = load('src/pages/components/follow-scroll.ts');
    const original = {};
    let callback;
    for (const [key, value] of Object.entries({
        ResizeObserver: class { observe() {} disconnect() {} },
        requestAnimationFrame: fn => { callback = fn; return 1; },
        cancelAnimationFrame: () => { callback = undefined; }
    })) {
        original[key] = Object.getOwnPropertyDescriptor(global, key);
        global[key] = value;
    }
    t.after(() => {
        for (const [key, descriptor] of Object.entries(original)) {
            if (descriptor) Object.defineProperty(global, key, descriptor);
            else delete global[key];
        }
    });
    document.documentElement.dataset.motion = 'System';
    let target = 0, reads = 0, time = 0;
    const frames = [];
    const stop = followScroll(document.body, () => { reads++; return target; }, p => frames.push(p));
    function tick() {
        const fn = callback;
        callback = undefined;
        fn(time += 16);
    }
    function scroll(to) {
        target = to;
        window.dispatchEvent(new window.Event('scroll'));
        tick();
    }
    tick();
    assert.deepEqual(frames, [0]);
    scroll(1);
    assert.ok(frames[1] > 0 && frames[1] < 1);
    tick();
    assert.equal(reads, 2);
    scroll(0);
    assert.ok(frames[3] < frames[2]);
    for (let i = 0; callback && i < 30; i++) tick();
    assert.equal(frames.at(-1), 0);
    assert.equal(callback, undefined);
    scroll(null);
    scroll(.8);
    assert.equal(frames.at(-1), .8);
    document.documentElement.dataset.motion = 'Reduced';
    scroll(.3);
    assert.equal(frames.at(-1), .8);
    stop();
    assert.equal(callback, undefined);
});
