const {createTestDom} = require('./dom-fixture.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const {act} = React;
const {createRoot} = require('react-dom/client');
const {MemoryRouter} = require('react-router');

const load = require('./load-source.cjs');
const playerIndex = load('src/pages/components/player/use-player-index-data.ts');

test('API directory team selection filters players and All teams restores them', async t => {
    const {dom, restoreDom} = createTestDom({url: 'https://example.test', pretendToBeVisual: true});
    // Bootstrap captures DOM availability when its modules are first loaded.
    const {ApiPlayerList} = load('src/pages/components/player/api-player-screens.tsx');
    const data = [['Amy', 'Team A'], ['Ben', 'Team B'], ['Cal', 'Team A']].map(([name, team], index) => ({
        id: name, name, average: 200 - index, games: 3, pinfall: 600, highGame: 220, highSeries: 600,
        appearanceSlices: [{teamName: team}],
    }));
    t.mock.method(playerIndex, 'usePlayerIndexData', () => ({data, isLoading: false, error: null}));
    const container = dom.window.document.getElementById('root');
    const root = createRoot(container);
    const names = () => [...container.querySelectorAll('tbody tr td:nth-child(2) a')].map(cell => cell.textContent);
    const click = async element => act(async () => element.click());
    try {
        await act(async () => root.render(React.createElement(MemoryRouter, null, React.createElement(ApiPlayerList))));
        assert.deepEqual(names(), ['Amy', 'Ben', 'Cal']);
        const toggle=container.querySelector('[aria-label="Details for Amy"]');
        await click(toggle);
        assert.equal(toggle.getAttribute('aria-expanded'),'true');
        await click(container.querySelector('.dropdown-toggle'));
        const team = container.querySelector('#api-team-team-a');
        assert.ok(team);
        await click(team);
        assert.equal(team.checked, true);
        assert.deepEqual(names(), ['Amy', 'Cal']);
        assert.equal(container.querySelector('.dropdown-toggle').textContent, 'Team A');
        await click([...container.querySelectorAll('.dropdown-item')].find(item => item.textContent === 'All teams'));
        assert.deepEqual(names(), ['Amy', 'Ben', 'Cal']);
        assert.equal(team.checked, false);
        const {useLocation}=require('react-router');
        function Route(){return React.createElement('output',null,useLocation().search);}
        await act(async()=>root.render(React.createElement(MemoryRouter,{key:'search',initialEntries:['/player?q=Amy']},React.createElement(ApiPlayerList),React.createElement(Route))));
        assert.deepEqual(names(),['Amy']);
        await click([...container.querySelectorAll('button')].find(b=>b.textContent==='Clear filters'));
        assert.equal(container.querySelector('output').textContent,'');
        assert.deepEqual(names(),['Amy','Ben','Cal']);
    } finally {
        await act(async () => root.unmount());
        restoreDom();
    }
});

test('date-specific series stats distinguish absences, incomplete nights and missing handicaps',()=>{
    const {nightValues}=load('src/pages/components/player/comparison-nights.tsx');
    assert.deepEqual(nightValues({scores:[150,192,237]}),[579,193,237,150,null]);
    assert.deepEqual(nightValues({scores:[],absent:true}),[null,null,null,null,null]);
    assert.deepEqual(nightValues({scores:[0,100]}),[null,50,100,0,null]);
});
