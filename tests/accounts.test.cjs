const {test} = require("node:test");
const assert = require("node:assert/strict");
const load = require("./load-source.cjs");
const {JSDOM} = require("jsdom");

function boot() {
    for (const file of ["../src/account-store.ts", "../src/pages/components/safe-storage.ts"]) {
        delete require.cache[require.resolve(file)];
    }
    return {store: load("src/account-store.ts"), storage: load("src/pages/components/safe-storage.ts")};
}

function browser(t) {
    const dom = new JSDOM("", {url: "https://example.org/bls/preview/"});
    for (const key of ["localStorage", "sessionStorage", "location", "history"]) {
        const previous = Object.getOwnPropertyDescriptor(global, key);
        Object.defineProperty(global, key, {configurable: true, value: dom.window[key]});
        t.after(() => previous ? Object.defineProperty(global, key, previous) : delete global[key]);
    }
    t.after(() => dom.window.close());
}

function mockFirebase(t, overrides) {
    const path = require.resolve("../src/account-firebase.ts");
    const original = require.cache[path];
    require.cache[path] = {exports:{
        async currentUser() { return {uid:"123", email:"player@example.org"}; },
        watchUser() {},
        ...overrides,
    }};
    t.after(() => { require.cache[path] = original; });
}

test("guest choices survive reload without changing production preferences", async t => {
    browser(t);
    mockFirebase(t, {async currentUser() { return null; }});
    localStorage.setItem("bls-design", "classic");
    const guest = boot();
    await guest.store.initialize();
    assert.equal(guest.store.getProfile(), "Guest");
    guest.storage.writeStorage("bls-design", "clubhouse");
    const choice = JSON.stringify({leagueId:"league", teamId:"red", playerId:"sam"});
    guest.storage.writeStorage("bls-my-player-frame", choice);
    assert.equal(localStorage.getItem("bls-design"), "classic");
    const reload = boot();
    await reload.store.initialize();
    assert.equal(reload.storage.readStorage("bls-design"), "clubhouse");
    assert.equal(reload.storage.readStorage("bls-my-player-frame"), choice);
});

test("signed-in settings use the Firebase UID, exclude other data and retry a failed save", async t => {
    browser(t);
    let reject = false;
    const calls = [];
    mockFirebase(t, {
        async preferences(uid) {
            calls.push(uid);
            return {
                saved: {"bls-design":"scoreboard", "bls-theme":"dark", unrelated:"private"},
                async save(values) {
                    if (reject) throw Error("Offline");
                    calls.push(values);
                },
            };
        },
    });
    const {store, storage} = boot();
    await store.initialize();
    assert.deepEqual(calls, ["123"]);
    assert.equal(store.getProfile(), "player@example.org");
    assert.equal(storage.readStorage("bls-design"), "scoreboard");
    storage.writeStorage("bls-theme", null);
    storage.writeStorage("bls-home-bowler-frame", "123");
    const choice = JSON.stringify({leagueId:"beer-league-api", teamId:"beer-team-2", playerId:"api-2-kim-0"});
    storage.writeStorage("bls-my-player-api", choice);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(calls.at(-1), {"bls-design":"scoreboard", "bls-home-bowler-frame":"123", "bls-my-player-api":choice});
    assert.equal(localStorage.getItem("bb-preview-Guest"), null);
    reject = true;
    storage.writeStorage("bls-motion", "Reduced");
    await new Promise(resolve => setImmediate(resolve));
    assert.match(store.getStatus(), /unsaved/);
    reject = false;
    store.retrySave();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(store.getStatus(), "Saved to account");
    assert.equal(calls.at(-1)["bls-motion"], "Reduced");
});

test("a failed Firestore read leaves changes in guest storage", async t => {
    browser(t);
    mockFirebase(t, {async preferences() { throw Error("Offline"); }});
    const {store,storage} = boot();
    await store.initialize();
    assert.equal(store.loadFailed(), true);
    storage.writeStorage("bls-theme", "dark");
    assert.equal(JSON.parse(localStorage.getItem("bb-preview-Guest"))["bls-theme"], "dark");
    assert.equal(store.canRetry(), false);
});

test("production guests retain their original device preferences independently of the preview", async t => {
    browser(t);
    mockFirebase(t, {async currentUser() { return null; }});
    global.__testEnv.MODE = "production";
    global.__testEnv.BASE_URL = "/bls/";
    t.after(() => { delete global.__testEnv.MODE; delete global.__testEnv.BASE_URL; });
    localStorage.setItem("bls-design", "classic");
    const preview = JSON.stringify({"bls-design":"cardinal"});
    localStorage.setItem("bb-preview-Guest", preview);
    const {store, storage} = boot();
    await store.initialize();
    assert.equal(storage.readStorage("bls-design"), "classic");
    storage.writeStorage("bls-design", "blue-lane");
    assert.equal(localStorage.getItem("bls-design"), "blue-lane");
    assert.equal(localStorage.getItem("bb-preview-Guest"), preview);
});

test("an unresponsive Google popup releases the sign-in button", async t => {
    browser(t);
    mockFirebase(t, {async currentUser() { return null; }, login() { return new Promise(() => {}); }});
    const {store} = boot();
    await store.initialize();
    t.mock.timers.enable({apis:["setTimeout"]});
    void store.signIn();
    assert.equal(store.getStatus(), "Opening Google…");
    t.mock.timers.tick(60000);
    assert.match(store.getStatus(), /Try again/);
});

test("BinBin portrait order saves to the account, survives a reload and resets", async t => {
    browser(t);
    const {createTestDom} = require("./dom-fixture.cjs");
    const {dom, restoreDom} = createTestDom({pretendToBeVisual:true});
    const React = require("react");
    const {act} = React;
    const {createRoot} = require("react-dom/client");
    const media = {matches:true, addEventListener() {}, removeEventListener() {}};
    dom.window.matchMedia = query => {
        assert.equal(query, "(max-width: 767px) and (orientation: portrait)");
        return media;
    };
    let saved = {};
    mockFirebase(t, {async preferences() {
        return {saved, async save(values) { saved = values; }};
    }});
    const {store} = boot();
    const Layout = load("src/pages/components/home/home-layout.tsx").default;
    const root = createRoot(document.getElementById("root"));
    t.after(async () => { await act(async () => root.unmount()); restoreDom(); });
    const {PanelSettings} = load("src/pages/components/home/home-layout.tsx");
    const h = React.createElement;
    const render = async source => act(async () => root.render(h(React.Fragment, null,
        h(Layout, {source}, "Home"), h("section", {id:"settings"}, h(PanelSettings, {source})))));
    const homeSettings = () => document.querySelector("#settings");
    const grid = () => document.querySelector(".home-portrait");
    const click = async name => act(async () => {
        const button = [...document.querySelectorAll("button")].find(el =>
            el.getAttribute("aria-label") === name || el.textContent.trim() === name);
        assert.ok(button, name);
        button.click();
    });
    await render("frame");
    assert.equal(grid(), null);
    assert.equal(homeSettings().childElementCount, 0);
    await store.initialize();
    await render("api");
    assert.equal(grid(), null);
    assert.equal(homeSettings().childElementCount, 0);
    await render("frame");
    await click("Arrange panels");
    assert.equal(grid().textContent, "Home");
    assert.equal(homeSettings().textContent.trim(), "Arrange panels");
    const rows = [...document.querySelectorAll(".modal li")];
    rows.forEach((row, i) => {
        row.getBoundingClientRect = () => new dom.window.DOMRect(0, i * 52, 320, 52);
    });
    const handle = rows[1].querySelector("button");
    const pointer = async (type, y) => act(async () => {
        const event = new dom.window.MouseEvent(type, {bubbles:true, clientX:290, clientY:y, button:0});
        Object.defineProperty(event, "isPrimary", {value:true});
        handle.dispatchEvent(event);
    });
    await pointer("pointerdown", 78);
    await pointer("pointermove", 65);
    await pointer("pointermove", 26);
    await pointer("pointerup", 26);
    // The pointer sensor suppresses the synthetic click immediately following a drop.
    await act(async () => new Promise(resolve => setTimeout(resolve, 80)));
    assert.equal(document.querySelector(".modal li").textContent, "Bowler & season stats");
    await click("Save");
    assert.match(saved["bls-home-order-frame"], /^bowler,lanes,/);
    assert.equal(localStorage.getItem("bls-home-order-frame"), null);
    const otherDevice = boot();
    await otherDevice.store.initialize();
    assert.equal(otherDevice.storage.readStorage("bls-home-order-frame"), saved["bls-home-order-frame"]);
    media.matches = false;
    await render("frame");
    assert.equal(grid(), null);
    assert.equal(homeSettings().childElementCount, 0);
    media.matches = true;
    await render("api");
    assert.equal(grid(), null);
    assert.equal(homeSettings().childElementCount, 0);
    await render("frame");
    assert.equal(grid().style.getPropertyValue("--order-bowler"), "0");
    await click("Arrange panels");
    await click("Reset");
    await click("Save");
    assert.equal(saved["bls-home-order-frame"], undefined);
    const reload = boot();
    await reload.store.initialize();
    assert.equal(reload.storage.readStorage("bls-home-order-frame"), null);
});
test("startup falls back to guest settings and ignores a late authentication result", async t => {
    browser(t);
    let finish;
    const delayed = new Promise(resolve => {finish=resolve;});
    let reads=0;
    mockFirebase(t, {currentUser:()=>delayed, async preferences(){reads++;return {saved:{}};}});
    const {store}=boot();
    t.mock.timers.enable({apis:["setTimeout"]});
    const start=store.initialize();
    await new Promise(resolve=>setImmediate(resolve));
    t.mock.timers.tick(8000);
    await start;
    assert.equal(store.loadFailed(),true);
    finish({uid:"late",email:"late@example.org"});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(store.getProfile(),"Guest");
    assert.equal(reads,0);
});

test("a stale tab only submits changed settings, including explicit clears", async t => {
    browser(t);
    const changes=[];
    mockFirebase(t, {async preferences(){
        return {saved:{"bls-theme":"dark","bls-motion":"Reduced"}, async save(values,keys){
            changes.push(keys.map(k=>[k,values[k]]));
        }};
    }});
    const {store,storage}=boot();
    await store.initialize();
    storage.writeStorage("bls-data-source","api");
    storage.writeStorage("bls-theme",null);
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(changes,[[["bls-data-source","api"]],[["bls-theme",undefined]]]);
});

test("primary bowling ball syncs with the account, survives reload and clears without affecting other settings", async t => {
    browser(t);
    let saved = {"bls-design":"scoreboard"};
    mockFirebase(t, {async preferences() {
        return {saved, async save(values, keys) {
            for (const key of keys) {
                if (Object.hasOwn(values, key)) saved[key] = values[key];
                else delete saved[key];
            }
        }};
    }});
    const first = boot();
    await first.store.initialize();
    first.storage.writeStorage("bls-primary-ball", "Storm Ion Max");
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(saved["bls-primary-ball"], "Storm Ion Max");
    assert.equal(localStorage.getItem("bls-primary-ball"), null);
    const second = boot();
    await second.store.initialize();
    assert.equal(second.storage.readStorage("bls-primary-ball"), "Storm Ion Max");
    second.storage.writeStorage("bls-primary-ball", null);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(saved, {"bls-design":"scoreboard"});
    const third = boot();
    await third.store.initialize();
    assert.equal(third.storage.readStorage("bls-primary-ball"), null);
});

test("guest can enter any primary ball, edit it, and clear it in Settings", async t => {
    browser(t);
    mockFirebase(t, {async currentUser() { return null; }});
    const {store, storage} = boot();
    await store.initialize();
    const {createTestDom} = require("./dom-fixture.cjs");
    const {dom, restoreDom} = createTestDom({pretendToBeVisual:true});
    const React = require("react");
    const {act} = React;
    const {createRoot} = require("react-dom/client");
    const PrimaryBallSettings = load("src/pages/components/primary-ball-settings.tsx").default;
    const root = createRoot(document.getElementById("root"));
    t.after(async () => { await act(async () => root.unmount()); restoreDom(); });
    await act(async () => root.render(React.createElement(PrimaryBallSettings)));
    const input = document.querySelector("#primary-ball");
    const summary = document.querySelector("summary");
    assert.match(summary.textContent, /Not set/);
    async function submit(value) {
        input.value = value;
        await act(async () => document.querySelector("form").dispatchEvent(new dom.window.Event("submit", {bubbles:true,cancelable:true})));
    }
    await submit("  Hammer Black Widow 3.0  ");
    assert.equal(storage.readStorage("bls-primary-ball"), "Hammer Black Widow 3.0");
    assert.match(summary.textContent, /Hammer Black Widow 3.0/);
    await submit("Custom ball");
    assert.equal(storage.readStorage("bls-primary-ball"), "Custom ball");
    await act(async () => [...document.querySelectorAll("button")].find(button => button.textContent === "Clear ball").click());
    assert.equal(storage.readStorage("bls-primary-ball"), null);
    assert.equal(input.value, "");
    assert.match(summary.textContent, /Not set/);
});
