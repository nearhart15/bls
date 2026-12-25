const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const {act} = React;
const {createTestDom} = require('./dom-fixture.cjs');
const load = require('./load-source.cjs');
const playerIndex = load('src/pages/components/player/use-player-index-data.ts');

function bowler(id, name, team) {
    const slice = {season: '2026 - 27', average: 190, games: 6, pinfall: 1140, highGame: 240, highSeries: 630, games200: 2};
    return {id, name, appearanceSlices: [{...slice, teamName: team, teamId: team, leagueId: "league", leagueName: "League"}], seasonSlices: [slice]};
}

async function fixture(t, getResult, extra = null, compact = false) {
    const {dom, restoreDom} = createTestDom({url: 'https://example.test', pretendToBeVisual: true});
    const previousStorage = Object.getOwnPropertyDescriptor(global, 'localStorage');
    Object.defineProperty(global, 'localStorage', {configurable: true, value: dom.window.localStorage});
    const {createRoot} = require('react-dom/client');
    const {MemoryRouter} = require('react-router');
    const {DataSourceProvider, useDataSource} = load('src/pages/components/data-source.tsx');
    const BowlerLaunchpad = load('src/pages/components/home/bowler-launchpad.tsx').default;
    t.mock.method(playerIndex, 'usePlayerIndexData', source => getResult(source));
    const container = dom.window.document.getElementById('root');
    let root;
    function Harness() {
        const {setSource} = useDataSource();
        return React.createElement(React.Fragment, null,
            React.createElement('button', {id: 'use-api', onClick: () => setSource('api')}, 'Use API'),
            React.createElement('button', {id: 'use-frame', onClick: () => setSource('frame')}, 'Use frame'),
            React.createElement(load('src/pages/components/player-settings.tsx').default),
            React.createElement(BowlerLaunchpad, {compact}), extra);
    }
    const render = async () => act(async () => {
        root ??= createRoot(container);
        root.render(React.createElement(MemoryRouter, null, React.createElement(DataSourceProvider, null, React.createElement(Harness))));
    });
    const unmount = async () => act(async () => { root?.unmount(); root = null; });
    t.after(async () => {
        await unmount();
        if (previousStorage) Object.defineProperty(global, 'localStorage', previousStorage);
        else delete global.localStorage;
        restoreDom();
    });
    await render();
    return {
        dom, container, render, unmount,
        click: async element => act(async () => element.click()),
        choices: () => [...container.querySelectorAll('.bls-bowler-choice')],
        profile: () => container.querySelector('.bls-bowler-profile'),
        search: async value => act(async () => {
            const input = container.querySelector('form input[type="search"]');
            Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(input, value);
            input.dispatchEvent(new dom.window.Event('input', {bubbles: true}));
        }),
    };
}

test('bowler selection persists per source and returns after remount without leaking across sources', async t => {
    const frame = [bowler('nick', 'Nick', 'Pins Go Boom!'), bowler('jose', 'José', 'Other Team')];
    const api = [bowler('api-amy', 'Amy', 'API Team'), bowler('api-lee', 'Lee', 'API Team')];
    const view = await fixture(t, source => ({data: source === 'api' ? api : frame, isLoading: false, error: null}));
    await view.click(view.choices().find(button => button.textContent.includes('José')));
    assert.equal(view.profile().getAttribute('href'), '/player/jose');
    assert.equal(view.dom.window.localStorage.getItem('bls-home-bowler-frame'), 'jose');
    await view.click(view.container.querySelector('#use-api'));
    assert.equal(view.profile().getAttribute('href'), '/player/api-amy');
    assert.equal(view.container.querySelector('.bls-bowler-pass').textContent.includes('José'), false);
    assert.equal(view.container.querySelector('a[href="/player/jose"]'), null);
    await view.click(view.choices().find(button => button.textContent.includes('Lee')));
    assert.equal(view.dom.window.localStorage.getItem('bls-home-bowler-api'), 'api-lee');
    await view.unmount();
    await view.render();
    assert.equal(view.profile().getAttribute('href'), '/player/api-lee');
    await view.click(view.container.querySelector('#use-frame'));
    assert.equal(view.profile().getAttribute('href'), '/player/jose');
    assert.equal(view.container.querySelector('a[href="/player/api-lee"]'), null);
});

test('search filters name and team context, submits the result, and explains an empty search', async t => {
    const entries = [bowler('nick', 'Nick', 'Pins Go Boom!'), bowler('jose', 'José', 'Other Team')];
    const view = await fixture(t, () => ({data: entries, isLoading: false, error: null}));
    await view.search('jose other');
    assert.deepEqual(view.choices().map(button => button.querySelector('strong').textContent), ['José']);
    await act(async () => view.container.querySelector('form').dispatchEvent(new view.dom.window.Event('submit', {bubbles: true, cancelable: true})));
    assert.equal(view.profile().getAttribute('href'), '/player/jose');
    await view.search('no such bowler');
    assert.equal(view.choices().length, 0);
    assert.match(view.container.querySelector('.bls-bowler-results').textContent, /No bowlers match/);
});

test('loading, failed, and empty source states preserve directory access without a stale profile link', async t => {
    let result = {data: null, isLoading: true, error: null};
    const view = await fixture(t, () => result);
    assert.match(view.container.querySelector('.bls-bowler-results').textContent, /Finding your league/);
    assert.equal(view.profile(), null);
    assert.ok(view.container.querySelector('.bls-bowler-pass a[href="/player"]'));
    result = {data: [bowler('stale', 'Stale', 'Old Team')], isLoading: false, error: new Error('Source unavailable')};
    await view.render();
    assert.match(view.container.querySelector('.bls-bowler-results').textContent, /Bowler search is unavailable/);
    assert.equal(view.profile(), null);
    assert.equal(view.container.querySelector('a[href="/player/stale"]'), null);
    result = {data: [], isLoading: false, error: null};
    await view.render();
    assert.match(view.container.querySelector('.bls-bowler-results').textContent, /No bowlers are available/);
    assert.equal(view.profile(), null);
});

test('My player filters teammates, updates Home and survives browsing, source changes and reload', async t => {
    const frame = [bowler('amy', 'Amy', 'Blue'), bowler('lee', 'Lee', 'Red'), bowler('sam', 'Sam', 'Red')];
    const api = [bowler('api-kim', 'Kim', 'Green'), bowler('api-sam', 'Sam Smith', 'Red!')];
    const Practice = load('src/pages/practice.tsx').default;
    const view = await fixture(t, source => ({data: source === 'api' ? api : frame}), React.createElement(Practice));
    const find = selector => view.container.querySelector(selector);
    const open = () => act(async () => {
        const details = find('details.bls-appearance');
        details.open = true;
        details.dispatchEvent(new view.dom.window.Event('toggle'));
    });
    const change = (selector, value) => act(async () => {
        const input = find(selector);
        input.value = value;
        input.dispatchEvent(new view.dom.window.Event('change', {bubbles: true}));
    });
    await open();
    assert.equal(find('#my-player').disabled, true);
    await change('#my-team', 'red');
    assert.deepEqual([...find('#my-player').options].map(option => option.value), ['', 'lee', 'sam']);
    await change('#my-player', 'sam');
    assert.equal(view.profile().getAttribute('href'), '/player/sam');
    assert.equal(find('#practice-player').value, 'sam');
    await change('#practice-player', 'lee');
    assert.equal(find('#practice-player').value, 'lee');
    assert.equal(find('#my-player').value, 'sam');
    await view.click(view.choices().find(button => button.textContent.includes('Amy')));
    assert.equal(view.profile().getAttribute('href'), '/player/amy');
    assert.equal(find('#my-source'), null);
    await view.click(find('#use-api'));
    assert.equal(view.profile().getAttribute('href'), '/player/api-sam');
    assert.equal(find('#my-player').value, 'sam');
    assert.equal(find('#practice-player').value, 'lee', 'explicit practice link keeps its player and source');
    await view.click(find('#use-frame'));
    await view.unmount();
    await view.render();
    await open();
    assert.equal(view.profile().getAttribute('href'), '/player/sam');
    await view.click(find('details.bls-appearance button'));
    assert.equal(find('#my-team').value, '');
    assert.equal(view.profile().getAttribute('href'), '/player/amy');
    await view.click(find('#use-api'));
    assert.equal(find('#my-player').value, '');
});

test('team matching keeps the newest appearance and resolves a surname initial only on the same team', () => {
    const {playerTeams} = load('src/data/player/player-teams.ts');
    const greg = bowler('gz', 'Greg Z', 'Hookers and Bowl');
    greg.appearanceSlices.unshift({...greg.appearanceSlices[0], season:'2024 - 25', teamId:'old'});
    const teams = playerTeams([greg], [
        bowler('api-z', 'Greg Zick', 'Hookers & Bowl'),
        bowler('api-w', 'Greg Wilson', 'Hookers & Bowl'),
        bowler('other', 'Greg Zick', 'Blue'),
    ]);
    assert.equal(teams.length, 2);
    const linked = teams[0].players.find(row => row.id === 'gz');
    assert.equal(linked.pair.frame.teamId, 'Hookers and Bowl');
    assert.equal(linked.pair.api.playerId, 'api-z');
    assert.equal(teams[1].players[0].pair.frame, undefined);
});

test('ambiguous first names and substitutes stay separate', () => {
    const {playerTeams} = load('src/data/player/player-teams.ts');
    const teams = playerTeams([bowler('sam', 'Sam', 'Red'), bowler('joe', 'Joe', 'Red')], [
        bowler('api-a', 'Sam Adams', 'Red'),
        bowler('api-b', 'Sam Baker', 'Red'),
        bowler('api-joe', 'Joe', 'Substitutes'),
    ]);
    assert.equal(teams.flatMap(team => team.players).length, 5);
    assert.ok(teams.every(team => team.players.every(row => !row.pair.frame || !row.pair.api)));
});

test('home series picker shows the selected scores and returns to the latest night', async t => {
    const {SeriesRecap} = load('src/pages/components/home/bowler-dashboard.tsx');
    const series = [
        {date:'2026-11-19', scores:[150,192,237]},
        {date:'2026-11-05', scores:[240,170,174]},
    ];
    const {container,click} = await fixture(t, () => ({data:[]}), React.createElement(SeriesRecap,{series}));
    const newer = container.querySelector('[aria-label="Newer series"]');
    const older = container.querySelector('[aria-label="Older series"]');
    const heading = () => container.querySelector('.bb-home-latest h2 [aria-hidden="false"]').textContent;
    assert.equal(heading(), 'Last series bowled');
    const scores = () => [...container.querySelectorAll('.bb-home-latest dd')].map(node => Number(node.textContent));
    assert.equal(newer.disabled,true);
    await click(older);
    assert.equal(heading(), 'Past series');
    assert.deepEqual(scores(),[240,170,174,584]);
    assert.equal(older.disabled,true);
    await click(container.querySelector('.bb-home-trend button'));
    assert.equal(heading(), 'Last series bowled');
    assert.deepEqual(scores(),[150,192,237,579]);
    assert.equal(newer.disabled,true);
});

test("scroll chapters reverse cleanly and show one highlight at each stop", () => {
    const {storyFrame} = load("src/pages/components/home/season-story.tsx");
    const start = storyFrame(0);
    assert.deepEqual(start.opacity,[1,0,0]);
    assert.deepEqual(storyFrame(.5).opacity,[0,1,0]);
    assert.equal(storyFrame(.5).side,1);
    assert.deepEqual(storyFrame(1).opacity,[0,0,1]);
    assert.deepEqual(storyFrame(0),start);
    for (let i = 0; i <= 100; i++) {
        const {opacity,zoom,turn} = storyFrame(i/100);
        assert.ok(opacity.every(value => value >= 0 && value <= 1));
        assert.ok(Number.isFinite(turn) && zoom > 0);
    }
});


test('primary ball changes Home artwork, persists on remount, and restores default on clear', async t => {
    const PrimaryBallSettings = load('src/pages/components/primary-ball-settings.tsx').default;
    const SeasonStory = load('src/pages/components/home/season-story.tsx').default;
    const {usePrimaryBallArtwork} = load('src/pages/components/primary-ball.ts');
    function Story() {
        const artwork = usePrimaryBallArtwork();
        return React.createElement(SeasonStory, {name:'Nick',team:'Pins Go Boom!',average:'190',games:6,highGame:240,highSeries:630,artwork});
    }
    const view = await fixture(t, () => ({data: [], isLoading: false, error: null}),
        React.createElement(React.Fragment,null,React.createElement(PrimaryBallSettings),React.createElement(Story)), true);
    const find = selector => view.container.querySelector(selector);
    const ball = () => find('.bb-home-ball-art img');
    const animatedBall = () => find('.season-resin img');
    async function save(value) {
        find('#primary-ball').value = value;
        await act(async () => find('#primary-ball').closest('form').dispatchEvent(new view.dom.window.Event('submit', {bubbles:true,cancelable:true})));
    }
    assert.equal(ball(), null);
    assert.ok(find('.season-resin canvas'));
    await save('Storm Ion Max');
    assert.match(ball().getAttribute('src'), /balls\/storm-ion-max\.jpg$/);
    assert.match(animatedBall().getAttribute('src'), /balls\/storm-ion-max\.jpg$/);
    assert.equal(find('.season-resin canvas'), null);
    assert.equal(find('.bb-home-primary-ball'), null);
    await view.unmount();
    await view.render();
    assert.match(ball().getAttribute('src'), /storm-ion-max\.jpg$/);
    await save('Hammer Black Widow 3.0');
    assert.match(animatedBall().getAttribute('src'), /hammer-black-widow-3\.jpg$/);
    await view.click([...view.container.querySelectorAll('button')].find(button => button.textContent === 'Clear ball'));
    assert.equal(ball(), null);
    assert.ok(find('.season-resin canvas'));
});

test('catalog names resolve only their matching ball and use bundled manufacturer images', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const {catalogBall, bowlingBalls} = load('src/pages/components/ball-catalog.ts');
    assert.equal(catalogBall('  ion max  ').name,'Storm Ion Max');
    assert.equal(catalogBall('Storm Phaze 2').name,'Storm Phaze II');
    assert.equal(catalogBall('Black Widow 3.0').name,'Hammer Black Widow 3.0');
    assert.equal(catalogBall('Black Widow 2.0'),undefined);
    for (const model of bowlingBalls) {
        const bytes = fs.readFileSync(path.join(__dirname,'../public/balls',model.file));
        assert.equal(bytes.readUInt16BE(0), 0xffd8);
    }
});
