const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-source.cjs');
const {savePinfallEntries} = load('src/data/pinfall/pinfall-github.ts');

const entry = {
    leagueId: '2627-winter-beer', teamId: 'team', week: 3, date: '2027-01-21', playerId: 'nick', playerName: 'Nick',
    games: Array.from({length: 3}, () => ({frames: Array.from({length: 10}, () => ({rolls: ['X'], standing: [], converted: []}))})),
};

test('direct save appends without replacing a published bowler and uses the latest file SHA', async () => {
    const originalFetch = global.fetch;
    const writes = [];
    global.fetch = async (url, options) => {
        if (options?.method === 'PUT') {
            writes.push(JSON.parse(options.body));
            return new Response('{}', {status: 200});
        }
        return new Response(JSON.stringify({sha: 'current-sha', encoding: 'base64', content: Buffer.from(JSON.stringify({version: 1, entries: []})).toString('base64')}), {status: 200});
    };
    try {
        const saved = await savePinfallEntries('sample-token', [entry]);
        assert.equal(saved.entries.length, 1);
        assert.equal(writes[0].sha, 'current-sha');
        assert.equal(writes[0].branch, 'main');
        assert.equal(Buffer.from(writes[0].content, 'base64').toString('utf8').includes('sample-token'), false);
    } finally { global.fetch = originalFetch; }
});

test('direct save refuses to overwrite a published bowler', async () => {
    const originalFetch = global.fetch;
    let writes = 0;
    global.fetch = async (_url, options) => {
        if (options?.method === 'PUT') { writes++; return new Response('{}', {status: 200}); }
        return new Response(JSON.stringify({sha: 'current-sha', encoding: 'base64', content: Buffer.from(JSON.stringify({version: 1, entries: [entry]})).toString('base64')}), {status: 200});
    };
    try {
        await assert.rejects(savePinfallEntries('sample-token', [entry]), /cannot be overwritten/);
        assert.equal(writes, 0);
    } finally { global.fetch = originalFetch; }
});
