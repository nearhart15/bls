const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const {createTestDom} = require('./dom-fixture.cjs');
const {useMobileZoom} = require('./load-source.cjs')('src/pages/components/use-mobile-zoom.ts');

test('mobile navigation tracks pinch zoom and panning, then resets at normal scale', async t => {
    const {dom, restoreDom} = createTestDom();
    const {window} = dom;
    window.innerWidth = 400;
    Object.defineProperties(window.document.documentElement, {
        clientWidth: {value: 400}, clientHeight: {value: 800},
    });
    const viewport = Object.assign(new window.EventTarget(), {
        scale: 2, width: 200, height: 400, offsetLeft: 0, offsetTop: 0,
    });
    window.visualViewport = viewport;
    const root = require('react-dom/client').createRoot(window.document.getElementById('root'));
    t.after(async () => {
        await React.act(() => root.unmount());
        restoreDom();
    });
    function Shell() {
        return React.createElement('div', {ref: useMobileZoom()});
    }
    await React.act(() => root.render(React.createElement(Shell)));
    const app = window.document.querySelector('#root > div');
    const value = key => app.style.getPropertyValue('--zoom-' + key);
    assert.equal(value('scale'), '0.5');
    assert.equal(value('x'), '-100px');
    assert.equal(value('bottom'), '-400px');
    Object.assign(viewport, {offsetLeft: 150, offsetTop: 300});
    viewport.dispatchEvent(new window.Event('scroll'));
    assert.equal(value('x'), '50px');
    assert.equal(value('top'), '300px');
    assert.equal(value('bottom'), '-100px');
    viewport.scale = 1;
    viewport.dispatchEvent(new window.Event('resize'));
    assert.equal(app.hasAttribute('data-zoomed'), false);
    assert.equal(app.style.length, 0);
});
