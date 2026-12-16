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
    assert.equal(localStorage.getItem("bls-design"), "classic");
    const reload = boot();
    await reload.store.initialize();
    assert.equal(reload.storage.readStorage("bls-design"), "clubhouse");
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
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(calls.at(-1), {"bls-design":"scoreboard", "bls-home-bowler-frame":"123"});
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
