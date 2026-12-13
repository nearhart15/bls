const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const React = require('react');
const {createRoot} = require('react-dom/client');
const {createTestDom} = require('./dom-fixture.cjs');
const load = require('./load-source.cjs');
const {ThemeProvider} = load('src/pages/components/theme.tsx');
const ThemeSelector = load('src/pages/components/theme-selector.tsx').default;
const startup = fs.readFileSync(path.join(__dirname, '../public/theme-init.js'), 'utf8');

async function fixture(t, saved, blocked = false) {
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
        root.render(React.createElement(ThemeProvider, null, React.createElement(ThemeSelector)));
    });
    const pick = value => React.act(async () => container.querySelector('input[value="' + value + '"]').click());
    function verify(design, mode, preference) {
        const element = dom.window.document.documentElement;
        assert.equal(element.dataset.design ?? 'classic', design);
        assert.equal(element.dataset.bsTheme, mode);
        assert.equal(element.style.colorScheme, mode);
        assert.equal(container.querySelector('input[name=bls-design]:checked').value, design);
        assert.equal(container.querySelector('input[name=bls-mode]:checked').value, preference);
        if (!blocked) {
            const beforePaint = {dataset: {}, style: {}};
            vm.runInNewContext(startup, {localStorage: storage, document: {documentElement: beforePaint}, window: dom.window});
            assert.deepEqual(beforePaint.dataset, {...element.dataset});
            assert.equal(beforePaint.style.colorScheme, mode);
        }
    }
    return {pick, verify, container, storage, async useLightDevice() {
        media.matches = false;
        await React.act(async () => media.dispatchEvent(new dom.window.Event('change')));
    }};
}

test('Classic retains the existing preference and all four designs remember their own light and dark modes', async t => {
    const {pick, verify, container} = await fixture(t, {'bls-theme': 'light'});
    verify('classic', 'light', 'light');
    const designs = ['classic', 'blue-lane', 'league-sheet', 'clubhouse', 'scoreboard'];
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

test('unknown design and mode values fall back to Classic and System before and after mount', async t => {
    const {verify} = await fixture(t, {'bls-design': 'unknown', 'bls-theme': 'unknown'});
    verify('classic', 'dark', 'system');
});

test('blocked storage still allows switching and remembering modes in the current session', async t => {
    const {pick, verify} = await fixture(t, {}, true);
    verify('classic', 'dark', 'system');
    await pick('league-sheet');
    await pick('light');
    await pick('scoreboard');
    verify('scoreboard', 'dark', 'system');
    await pick('league-sheet');
    verify('league-sheet', 'light', 'light');
});
