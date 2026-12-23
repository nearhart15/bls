const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const {createRoot} = require('react-dom/client');
const {createTestDom} = require('./dom-fixture.cjs');
const load = require('./load-source.cjs');

test('a slow quick-link route keeps the old scroll position until its content is mounted', async t => {
    const pending = Promise.withResolvers();
    const Standings = React.lazy(() => pending.promise);
    const h = React.createElement;
    const {restoreDom} = createTestDom({url:'https://example.test', pretendToBeVisual:true});
    const container = document.getElementById('root');
    const root = createRoot(container);
    t.after(async () => { await React.act(async () => root.unmount()); restoreDom(); });
    await React.act(async () => {
        const {MemoryRouter, Routes, Route} = require('react-router');
        const {DataSourceProvider} = load('src/pages/components/data-source.tsx');
        const Layout = load('src/pages/layout.tsx').default;
        root.render(h(MemoryRouter, null, h(DataSourceProvider, null, h(Routes, null,
            h(Route, {element:h(Layout)}, h(Route, {index:true, element:h('div', null, 'Home scores')}),
                h(Route, {path:'/beer-league', element:h(Standings)}))))));
    });
    const scrolls = [];
    window.scrollTo = ({top}) => scrolls.push([top, container.querySelector('main').textContent]);
    await React.act(async () => container.querySelector('.bls-quick-links a[href="/beer-league"]').click());
    assert.deepEqual(scrolls, []);
    assert.match(container.querySelector('main').textContent, /Home scores/);
    await React.act(async () => pending.resolve({default: () => h('div', null, 'Standings ready')}));
    assert.equal(scrolls.length, 1);
    assert.equal(scrolls[0][0], 0);
    assert.match(scrolls[0][1], /League night.*Standings ready/);
});
