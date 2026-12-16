const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-source.cjs');
const {savePinfallEntries} = load('src/data/pinfall/pinfall-github.ts');

const entry = {
    leagueId: '2627-winter-beer', teamId: 'team', week: 3, date: '2027-01-21', playerId: 'nick', playerName: 'Nick',
    games: Array.from({length: 3}, () => ({frames: Array.from({length: 10}, (_, index) => ({rolls: index === 9 ? ['X','X','X'] : ['X'], standing: [], converted: []}))})),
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
test('large pinfall reads use the metadata revision and report a concurrent update', async t => {
    const sha = 'a'.repeat(40);
    const rows = Array.from({length:260}, (_,i)=>({...entry,playerId:'bowler'+i}));
    const serialized = JSON.stringify({version:1,entries:rows},null,2);
    assert.ok(Buffer.byteLength(serialized)>1024*1024);
    const requests=[];
    t.mock.method(global,'fetch',async(url,options)=>{
        requests.push(url);
        if(options.method==='PUT'){
            const body=JSON.parse(options.body);
            assert.equal(body.sha,sha);
            assert.equal(JSON.parse(Buffer.from(body.content,'base64')).entries.length,261);
            return new Response('{}',{status:409});
        }
        if(url.endsWith('/git/blobs/'+sha)){
            return Response.json({sha,content:Buffer.from(serialized).toString('base64'),encoding:'base64'});
        }
        assert.equal(options.headers.Accept,'application/vnd.github.object+json');
        return Response.json({sha,encoding:'none',content:'',size:Buffer.byteLength(serialized)});
    });
    await assert.rejects(savePinfallEntries('mock',[entry]),/changed/);
    assert.equal(requests.length,3);
});
test('a failed revision read stops publishing before the write',async t=>{
    const requests=[];
    t.mock.method(global,'fetch',async(url,options)=>{
        requests.push(options.method);
        return url.includes('/git/blobs/')?new Response('{}',{status:503}):Response.json({sha:'a'.repeat(40),encoding:'none'});
    });
    await assert.rejects(savePinfallEntries('mock',[entry]),/Could not read/);
    assert.deepEqual(requests,['GET','GET']);
});
test('only the owner account can enter the publisher',async t=>{
    const {verifyPinfallToken}=load('src/data/pinfall/pinfall-github.ts');
    let login='scorekeeper';
    t.mock.method(global,'fetch',async()=>Response.json({login,permissions:{push:true}}));
    await assert.rejects(verifyPinfallToken('mock'),/owner/);
    login='nearhart15';
    await verifyPinfallToken('mock');
});
