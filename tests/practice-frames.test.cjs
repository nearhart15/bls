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

test("switching back from manual entry restores the selected photo and history target", async t => {
    const load = require("./load-source.cjs");
    const {dom,restoreDom}=require("./dom-fixture.cjs").createTestDom({url:"https://example.test/bls/"});
    const {act,createElement:h}=require("react");
    const {MemoryRouter}=require("react-router");
    const root=require("react-dom/client").createRoot(document.getElementById("root"));
    const player={id:"test",name:"Player One",appearanceSlices:[]};
    t.mock.method(load("src/pages/components/data-source.tsx"),"useDataSource",()=>({source:"frame"}));
    t.mock.method(load("src/pages/components/my-player.ts"),"useMyPlayer",()=>({playerId:player.id}));
    t.mock.method(load("src/pages/components/player/use-player-index-data.ts"),"usePlayerIndexData",()=>({data:[player]}));
    t.mock.method(load("src/data/practice/practice-store.ts"),"listPracticeSessions",async()=>[]);
    let draws=0;
    dom.window.HTMLCanvasElement.prototype.getContext=()=>({drawImage:()=>{draws++;}});
    const original=global.createImageBitmap;
    global.createImageBitmap=async()=>({width:800,height:600,close(){}});
    t.after(async()=>{await act(async()=>root.unmount());restoreDom();global.createImageBitmap=original;});
    const Practice=load("src/pages/practice.tsx").default;
    const click=txt=>act(async()=>[...document.querySelectorAll("button")].find(b=>b.textContent.includes(txt)).click());
    await act(async()=>root.render(h(MemoryRouter,null,h(Practice))));
    await click("Choose scoreboard photo");
    const input=document.getElementById("practice-photo");
    Object.defineProperty(input,"files",{value:[new window.File(["test"],"test.jpg",{type:"image/jpeg"})]});
    await act(async()=>{input.dispatchEvent(new window.Event("change",{bubbles:true}));});
    await click("Enter frames manually");
    await click("Choose scoreboard photo");
    assert.equal(document.querySelector("canvas").width,800);
    assert.equal(draws,2);
    assert.ok(document.getElementById("practice-history"));
});
