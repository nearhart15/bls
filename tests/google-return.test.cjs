const {test} = require("node:test");
const assert = require("node:assert/strict");
const {JSDOM} = require("jsdom");
const load = require("./load-source.cjs");

function setup(t, base = "/bls/") {
    const dom = new JSDOM("", {url: "https://nearhart15.github.io" + base + "#/player/123"});
    for (const key of ["sessionStorage", "location", "history", "window", "navigator"]) {
        const previous = Object.getOwnPropertyDescriptor(global, key);
        Object.defineProperty(global, key, {configurable: true, value: dom.window[key]});
        t.after(() => previous ? Object.defineProperty(global, key, previous) : delete global[key]);
    }
    t.after(() => dom.window.close());
    global.__testEnv.BASE_URL = base;
    t.after(() => { delete global.__testEnv.BASE_URL; });
    delete require.cache[require.resolve("../src/google-return.ts")];
    return load("src/google-return.ts");
}

test("recognizes iPhone Home Screen and standalone display mode separately", t => {
    const flow = setup(t);
    assert.equal(flow.installed(), false);
    navigator.standalone = true;
    assert.equal(flow.installed(), true);
    navigator.standalone = false;
    window.matchMedia = query => ({matches: query === "(display-mode: standalone)"});
    assert.equal(flow.installed(), true);
});

function response(flow, changes = {}) {
    const google = new URL(flow.googleUrl());
    const params = google.searchParams;
    assert.equal(google.origin, "https://accounts.google.com");
    assert.equal(params.get("response_type"), "id_token");
    const claims = {aud:params.get("client_id"), nonce:params.get("nonce"), ...changes};
    const token = "header." + Buffer.from(JSON.stringify(claims)).toString("base64url") + ".signature";
    const callback = params.get("redirect_uri") + "#state=" + params.get("state") + "&id_token=" + token;
    history.replaceState(null, "", callback);
    return {token, callback};
}

for (const base of ["/bls/", "/bls/preview/beer-league-pdf-import-test/"]) {
    test("restores the original route and consumes a Google return only once on " + base, t => {
        const flow = setup(t, base);
        const {token, callback} = response(flow);
        assert.equal(location.pathname, base);
        assert.equal(flow.googleReturn(), token);
        assert.equal(location.hash, "#/player/123");
        assert.equal(location.search, "");
        history.replaceState(null, "", callback);
        assert.throws(flow.googleReturn);
        assert.equal(location.hash, "");
    });
}

test("rejects mismatched, cancelled and expired sign-ins before handing credentials to Firebase", t => {
    const flow = setup(t);
    for (const changes of [{nonce:"other"}, {aud:"other"}]) {
        response(flow, changes);
        assert.throws(flow.googleReturn);
        assert.equal(location.hash, "#/player/123");
    }
    const {callback} = response(flow);
    history.replaceState(null, "", callback.replace("state=", "state=wrong"));
    assert.throws(flow.googleReturn);
    response(flow);
    history.replaceState(null, "", "?signin=google#error=access_denied");
    assert.throws(flow.googleReturn);
    response(flow);
    const now = Date.now();
    t.mock.method(Date, "now", () => now + 660000);
    assert.throws(flow.googleReturn);
    assert.equal(location.hash, "");
});
