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

test('preview waits for strike and spare bonuses and stops at incomplete or invalid frames',()=>{
 const {practicePreview}=load('src/data/practice/practice-frames.ts');
 assert.deepEqual(practicePreview(['X','X']),{score:0,settled:0,pending:2});
 assert.deepEqual(practicePreview(['X','9/','8-','','99']),{score:46,settled:3,pending:0});
 assert.equal(practicePreview(['99']).settled,0);
 assert.equal(practicePreview([...Array(9).fill('X'),'XXX']).score,300);
});
