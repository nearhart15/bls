const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-source.cjs');
const {chapterFor} = load('src/pages/components/page-scene.tsx');

test('every non-home screen has its own scene and an internal navigation action', () => {
    for (const path of ['/settings','/league','/league/fall','/league/fall/team','/beer-league',
        '/studio/archive/bowler','/player','/player/compare','/player/handicap','/player/leaderboard',
        '/player/ne1','/team/compare','/score-utils','/practice','/pinfall-input']) {
        const [,title,art,,href] = chapterFor(path);
        assert.notEqual(title,'Out of bounds',path);
        assert.ok(art);
        assert.match(href,/^\/(?:[^/]|$)/);
        assert.deepEqual(chapterFor(path+'/'),chapterFor(path));
    }
    assert.equal(chapterFor('/constructor')[1],'Out of bounds');
});

test('chapter shortcuts preserve the bowler or league being viewed', () => {
    assert.equal(chapterFor('/player/ne1')[4],'/studio/binbin/ne1');
    assert.equal(chapterFor('/player/api-18-nick-earhart-0')[4],'/studio/archive/api-18-nick-earhart-0');
    assert.equal(chapterFor('/beer-league')[4],'/team/compare?source=api');
    assert.equal(chapterFor('/league')[4],'/team/compare?source=frame');
});

test('only the animated strike scene adds a ball and a staggered collision to the ten pins', () => {
    const React = require('react');
    const {renderToStaticMarkup} = require('react-dom/server');
    const PinRack = load('src/pages/components/pin-rack.tsx').default;
    const rack = strike => renderToStaticMarkup(React.createElement(PinRack, {strike}));
    const scene = rack(true);
    assert.equal(scene.match(/<ellipse/g).length, 10);
    assert.match(scene, /strike-ball/);
    assert.match(scene, /strike-wave/);
    assert.match(scene, /var\(--travel, 0\) - 0.31/);
    assert.doesNotMatch(rack(false), /strike-ball|strike-wave|--travel/);
});

test('right-handed shot hooks into the pocket and rolls with distance', () => {
    const {rackMotion, strikeMotion} = load('src/pages/components/strike-motion.ts');
    assert.ok(strikeMotion(.45).x > strikeMotion(0).x);
    assert.equal(rackMotion(.31).x,196);
    assert.deepEqual(rackMotion(.71),rackMotion(1));
    for (let i=1; i<=320; i++) {
        const a = strikeMotion((i-1)/160), b = strikeMotion(i/160);
        const distance = Math.hypot(b.x-a.x,b.y-a.y);
        const ratio = (b.turn-a.turn)*24*(a.scale+b.scale)/distance;
        assert.ok(ratio >= .649 && ratio <= 1.001);
        if (i>128) assert.ok(Math.abs(ratio-1)<.001);
    }
});
