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

test("preview profiles isolate guest, demo and production settings across reloads", async t => {
    browser(t);
    localStorage.setItem("bls-design", "classic");
    for (const [name, design] of [["Guest","blue-lane"], ["Demo 1","clubhouse"], ["Demo 2","cardinal"]]) {
        if (name !== "Guest") localStorage.setItem("bb-preview-active", name);
        const {store, storage} = boot();
        await store.initialize();
        assert.equal(store.getProfile(), name);
        assert.equal(storage.readStorage("bls-design"), "classic");
        storage.writeStorage("bls-design", design);
        storage.writeStorage("bls-home-bowler-api", name);
        storage.writeStorage("bls-motion", "Off");
    }
    assert.equal(localStorage.getItem("bls-design"), "classic");
    localStorage.setItem("bb-preview-active", "Demo 1");
    const {store, storage} = boot();
    await store.initialize();
    assert.equal(storage.readStorage("bls-design"), "clubhouse");
    assert.equal(storage.readStorage("bls-home-bowler-api"), "Demo 1");
    assert.equal(storage.readStorage("bls-motion"), "Off");
});

test("PKCE callback loads only allowed preferences and queues writes for the signed-in user", async t => {
    browser(t);
    history.replaceState(null, "", "?code=abc");
    global.__testEnv.AUTH_URL = "https://example.supabase.co";
    const calls = [];
    let reject = false;
    const user = {id:"a", email:"demo@example.org", user_metadata:{boom_board_preview:{
        "bls-design": "scoreboard", "bls-theme": "dark", "unrelated": "private"
    }}};
    class AuthClient {
        constructor(options) { calls.push(options.flowType); }
        async exchangeCodeForSession(code) { calls.push(code); return {}; }
        async getSession() { return {data:{session:{user}}}; }
        async getUser() { return {data:{user}}; }
        onAuthStateChange() {}
        async updateUser({data}) {
            calls.push(data.boom_board_preview);
            return {error: reject ? Error("Offline") : null};
        }
        async signInWithOAuth({provider, options}) { calls.push([provider,options.redirectTo]); return {}; }
    }
    const path = require.resolve("@supabase/auth-js");
    const original = require.cache[path];
    require.cache[path] = {exports:{AuthClient}};
    t.after(() => { require.cache[path] = original; delete global.__testEnv.AUTH_URL; });
    const {store, storage} = boot();
    await store.initialize();
    assert.deepEqual(calls, ["pkce", "abc"]);
    assert.equal(location.search, "");
    assert.equal(store.getProfile(), user.email);
    assert.equal(storage.readStorage("bls-design"), "scoreboard");
    assert.equal(storage.readStorage("unrelated"), null);
    storage.writeStorage("bls-theme", null);
    storage.writeStorage("bls-home-bowler-frame", "123");
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(calls.at(-1), {"bls-design":"scoreboard", "bls-home-bowler-frame":"123"});
    assert.equal(localStorage.getItem("bls-design"), null);
    reject = true;
    storage.writeStorage("bls-motion", "Reduced");
    await new Promise(resolve => setImmediate(resolve));
    assert.match(store.getStatus(), /unsaved/);
    reject = false;
    store.retrySave();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(store.getStatus(), "Saved to account");
    for (const provider of ["google","apple"]) {
        await store.signIn(provider);
        assert.deepEqual(calls.at(-1), [provider, "https://example.org/bls/preview/"]);
    }
});
