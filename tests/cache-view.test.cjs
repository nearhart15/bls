const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-source.cjs');
const {createTestDom} = require('./dom-fixture.cjs');
const {restoreDom} = createTestDom({url:'https://example.test/'});
const {act,createElement:h} = require('react');
const {createRoot} = require('react-dom/client');
const {ContextCacheProvider} = load('src/pages/components/cache/context-cache.tsx');
const {useCachedFetcher} = load('src/pages/components/cache/data-loader.tsx');
const {applicationCache} = load('src/data/utils/cache.ts');
const {getDataQuality} = load('src/data/utils/data-quality.ts');

test('changing players hides stale results, ignores late loads and clears partial data warnings', async () => {
    const root = createRoot(document.getElementById('root'));
    const slow = Promise.withResolvers();
    const seen = [];
    function Player({id, fetcher, enabled}) {
        const result = useCachedFetcher(fetcher, 'players', id, enabled);
        seen.push(result.isLoading ? 'pending' : result.data?.name ?? 'idle');
        return null;
    }
    const show = (id, fetcher, enabled=true) => act(async () => {
        root.render(h(ContextCacheProvider, null, h(Player, {id, fetcher, enabled})));
    });
    try {
        let calls=0;
        const loadWhenReady=async()=>{calls++;return {name:'Ready'};};
        await show('waiting',loadWhenReady,false);
        assert.equal(seen.at(-1),'idle');
        assert.equal(calls,0);
        await show('waiting',loadWhenReady);
        assert.equal(calls,1);
        assert.equal(seen.at(-1),'Ready');
        applicationCache.put('players', 'A', {name:'A'});
        const cached = () => assert.fail('unexpected cache miss');
        await show('A', cached);
        assert.equal(seen.at(-1), 'A');
        await show('B', () => slow.promise);
        assert.equal(seen.at(-1), 'pending');
        await show('A', cached);
        await act(async () => slow.resolve({name:'B', warnings:['old']}));
        assert.equal(seen.at(-1), 'A');
        assert.deepEqual(getDataQuality(), []);
        await show('C', async () => ({name:'C', warnings:['partial']}));
        assert.deepEqual(getDataQuality(), ['partial']);
        assert.equal(applicationCache.get('players','C'), null);
        const start = seen.length;
        await show('A', cached);
        assert.deepEqual(seen.slice(start), ['pending','A']);
        assert.deepEqual(getDataQuality(), []);
        await act(async () => root.render(null));
        const remount = seen.length;
        await show('A', cached);
        assert.deepEqual(seen.slice(remount), ['A']);
    } finally {
        await act(async () => root.unmount());
        restoreDom();
    }
});
