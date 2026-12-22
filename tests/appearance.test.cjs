const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const React = require('react');
const {createRoot} = require('react-dom/client');
const {createTestDom} = require('./dom-fixture.cjs');
const load = require('./load-source.cjs');
const {ThemeProvider, designIds} = load('src/pages/components/theme.tsx');
const ThemeSelector = load('src/pages/components/theme-selector.tsx').default;
const startup = fs.readFileSync(path.join(__dirname, '../public/theme-init.js'), 'utf8');

async function fixture(t, saved, {blocked = false, renderChild = () => React.createElement(ThemeSelector)} = {}) {
    const {dom, restoreDom} = createTestDom({url: 'https://example.test', pretendToBeVisual: true});
    const original = Object.getOwnPropertyDescriptor(global, 'localStorage');
    const storage = blocked ? new Proxy({}, {get() { throw new Error('Storage denied'); }}) : dom.window.localStorage;
    for (const [key, value] of Object.entries(saved)) storage.setItem(key, value);
    Object.defineProperty(global, 'localStorage', {configurable: true, value: storage});
    const media = new dom.window.EventTarget();
    media.matches = true;
    dom.window.matchMedia = () => media;

    const container = dom.window.document.getElementById('root');
    const root = createRoot(container);
    t.after(async () => {
        await React.act(async () => root.unmount());
        if (original) Object.defineProperty(global, 'localStorage', original);
        else delete global.localStorage;
        restoreDom();
    });
    await React.act(async () => {
        root.render(React.createElement(ThemeProvider, null, renderChild()));
    });
    const pick = value => React.act(async () => container.querySelector('input[value="' + value + '"]').click());
    function verify(design, mode, preference) {
        const element = dom.window.document.documentElement;
        assert.equal(element.dataset.design, design);
        assert.equal(element.dataset.bsTheme, mode);
        assert.equal(element.style.colorScheme, mode);
        assert.equal(container.querySelector('input[name=bls-design]:checked').value, design);
        assert.equal(container.querySelector('input[name=bls-mode]:checked').value, preference);
        if (!blocked) {
            const beforePaint = {dataset: {}, style: {}};
            vm.runInNewContext(startup, {localStorage: storage, document: {documentElement: beforePaint, querySelectorAll: () => []},
                window: {matchMedia: () => ({matches: media.matches, addEventListener() {}})}});
            assert.deepEqual(beforePaint.dataset, {...element.dataset});
            assert.equal(beforePaint.style.colorScheme, mode);
        }
    }
    return {pick, verify, container, storage, async useLightDevice() {
        media.matches = false;
        await React.act(async () => media.dispatchEvent(new dom.window.Event('change')));
    }};
}

test('all themes retain the same main menu, Stats and Utilities links and open the Settings page from quick links', async t => {
    const {pick, container} = await fixture(t, {}, {renderChild() {
        // Bootstrap binds the dropdown listeners to the current document at import.
        const {MemoryRouter, Routes, Route} = require('react-router');
        const {DataSourceProvider} = load('src/pages/components/data-source.tsx');
        const Layout = load('src/pages/layout.tsx').default;
        const Settings = load('src/pages/settings.tsx').default;
        const h = React.createElement;
        return h(MemoryRouter, null, h(DataSourceProvider, null, h(Routes, null,
            h(Route, {element:h(Layout)}, h(Route, {index:true, element:h("div")}),
                h(Route, {path:"/settings", element:h(Settings)})))));
    }});
    const find = selector => container.querySelector(selector);
    const click = selector => React.act(async () => find(selector).click());
    const links = selector => Object.fromEntries(Array.from(container.querySelectorAll(selector), link => [link.textContent, link.getAttribute('href')]));
    for (const id of ['classic', 'blue-lane', 'league-sheet', 'clubhouse', 'scoreboard', 'cardinal', 'burnt-orange']) {
        await click('#utilities-nav');
        assert.equal(find('.bls-utilities .bls-appearance'), null);
        await click('#utilities-nav');
        await click('.bls-quick-links a[href="/settings"]');
        assert.ok(find('.bls-settings-page .bls-appearance'));
        assert.equal(find('details.bls-appearance').open, false);
        await click('.bls-appearance summary');
        await pick(id);
        await pick('dark');
        assert.equal(find('.bls-quick-links a:last-child').textContent, 'Settings');
        assert.deepEqual(links('.bls-quick-links a'), {
            Home: '/', Teams: '/league', Standings: '/beer-league', Players: '/player', Settings: '/settings'
        });
        assert.equal(find('details.bls-appearance').open, true);
        assert.equal(find('.bls-quick-links a.active').textContent, 'Settings');
        assert.deepEqual(links('.bls-header-links > a'), {
            Home: '/', 'Team League Data': '/league', 'Full League Info': '/beer-league', Settings: '/settings'
        });
        assert.deepEqual(links('.bls-utilities a.dropdown-item'), {
            'Series Chase': '/score-utils', Practice: '/practice', 'Pinfall Data Input': '/pinfall-input'
        });
        await click('.bls-appearance summary');
        assert.equal(find('details.bls-appearance').open, false);
        assert.match(find('.bls-theme-current').textContent, / · Dark$/);
        await click('.bls-appearance summary');
        await click('.bls-quick-links a[href="/"]');
        await click('#players-nav');
        assert.deepEqual(links('#players-nav + .dropdown-menu.show a.dropdown-item'), {
            Players: '/player', 'Stat Lab': '/studio/binbin/ne1', Leaderboard: '/player/leaderboard', 'Player Compare': '/player/compare',
            'Team Compare': '/team/compare', 'Handicap Guide': '/player/handicap'
        });
        await click('#players-nav');
    }
});

test('each theme uses distinct bowling artwork in both light and dark modes', async t => {
    const {container, pick} = await fixture(t, {});
    const doc = container.ownerDocument;
    const style = doc.createElement('style');
    style.textContent = require('sass-embedded').compile(path.join(__dirname, '../src/sass/appearance.scss')).css;
    doc.head.append(style);

    for (const design of designIds) {
        await pick(design);
        const image = design === 'classic' ? 'bowling-strike' : `themes/${design}`;
        for (const mode of ['light', 'dark']) {
            await pick(mode);
            const art = doc.defaultView.getComputedStyle(doc.documentElement).getPropertyValue('--bb-art');
            assert.equal(art.trim(), `url("../assets/${image}.webp")`, `${design} in ${mode} mode`);
        }
    }
});

test('Classic retains the existing preference and each design remembers its own light and dark modes', async t => {
    const {pick, verify, container} = await fixture(t, {'bls-theme': 'light'});
    verify('classic', 'light', 'light');
    const designs = ['classic', 'blue-lane', 'league-sheet', 'clubhouse', 'scoreboard', 'cardinal', 'burnt-orange'];
    assert.deepEqual(Array.from(container.querySelectorAll('input[name=bls-design]'), input => input.value), designs);
    for (const design of designs.slice(1)) {
        await pick(design);
        verify(design, 'dark', 'system');
        await pick('light');
        verify(design, 'light', 'light');
        await pick('dark');
        verify(design, 'dark', 'dark');
    }
    await pick('classic');
    verify('classic', 'light', 'light');
    await pick('blue-lane');
    verify('blue-lane', 'dark', 'dark');
});

test('System follows device changes and clears only the current override', async t => {
    const {pick, verify, storage, useLightDevice} = await fixture(t, {
        'bls-design': 'clubhouse', 'bls-theme.clubhouse': 'light', 'bls-theme.scoreboard': 'dark'
    });
    verify('clubhouse', 'light', 'light');
    await pick('system');
    verify('clubhouse', 'dark', 'system');
    assert.equal(storage.getItem('bls-theme.clubhouse'), null);
    await useLightDevice();
    verify('clubhouse', 'light', 'system');
    await pick('scoreboard');
    verify('scoreboard', 'dark', 'dark');
});

test('browser and Home Screen icons follow the device independently of the page mode', t => {
    const {JSDOM} = require('jsdom');
    const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8').replaceAll('%BASE_URL%', '/bls/');
    const dom = new JSDOM(html, {url: 'https://example.test/bls/'});
    t.after(() => dom.window.close());
    const {document} = dom.window;
    const device = new EventTarget();
    device.matches = false;
    vm.runInNewContext(startup, {document,
        localStorage: {getItem: key => key === 'bls-theme' ? 'dark' : null}, window: {matchMedia: () => device}});

    function verifyIcons(dark) {
        const prefix = dark ? 'boom-board-dark-' : 'boom-board-';
        const manifest = dark ? 'site.webmanifest' : 'site-light.webmanifest';
        assert.equal(new URL(document.querySelector('link[rel="manifest"]').href).pathname, '/bls/' + manifest);
        const links = document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]');
        assert.equal(links[0].href, links[1].href);
        const icons = Array.from(links, link => ({src: link.href, sizes: link.getAttribute('sizes')}));
        icons.push(...JSON.parse(fs.readFileSync(path.join(__dirname, '../public', manifest), 'utf8')).icons);
        assert.deepEqual(icons.map(icon => icon.sizes).sort(), ['180x180', '180x180', '192x192', '512x512']);
        for (const {src, sizes} of icons) {
            const filename = prefix + sizes.split('x')[0] + '.png';
            assert.equal(new URL(src, document.baseURI).pathname, '/bls/icons/' + filename);
            const png = fs.readFileSync(path.join(__dirname, '../public/icons', filename));
            assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes);
        }
    }
    assert.equal(document.documentElement.dataset.bsTheme, 'dark');
    verifyIcons(false);
    device.matches = true;
    device.dispatchEvent(new Event('change'));
    verifyIcons(true);
});

test('unknown design and mode values fall back to Classic and System before and after mount', async t => {
    const {verify} = await fixture(t, {'bls-design': 'unknown', 'bls-theme': 'unknown'});
    verify('classic', 'dark', 'system');
});

test('blocked storage still allows switching and remembering modes in the current session', async t => {
    const {pick, verify} = await fixture(t, {}, {blocked: true});
    verify('classic', 'dark', 'system');
    await pick('league-sheet');
    await pick('light');
    await pick('scoreboard');
    verify('scoreboard', 'dark', 'system');
    await pick('league-sheet');
    verify('league-sheet', 'light', 'light');
});
