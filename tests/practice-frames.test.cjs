const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-source.cjs');
const {scorePracticeFrames} = load('src/data/practice/practice-frames.ts');

test('practice frames score a perfect game and preserve marks', () => {
    const result = scorePracticeFrames([...Array(9).fill('X'), 'XXX']);
    assert.equal(result.score, 300);
    assert.deepEqual(result.frames[9], ['X', 'X', 'X']);
});

test('practice frames score spares and opens', () => {
    const spares = scorePracticeFrames([...Array(9).fill('9/'), '9/9']);
    assert.equal(spares.score, 190);
    const open = scorePracticeFrames([...Array(10).fill('9-')]);
    assert.equal(open.score, 90);
});

test('practice frames reject incomplete and impossible games', () => {
    for (const frames of [
        [...Array(9).fill('X'), 'X'],
        [...Array(9).fill('9/'), '9/'],
        [...Array(9).fill('X'), 'X99'],
        [...Array(9).fill('X'), ''],
    ]) assert.throws(() => scorePracticeFrames(frames));
});
