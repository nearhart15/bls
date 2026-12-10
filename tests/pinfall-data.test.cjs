const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-source.cjs');
const {deckIssue, entryFromDecks, expectedPinCounts, pinfallKey, validatePinfallFile} = load('src/data/pinfall/pinfall-data.ts');

test('first-ball pin leaves and second-ball conversions follow recorded marks', () => {
    assert.deepEqual(expectedPinCounts(['9', '-']), {standing: 1, converted: 0});
    assert.deepEqual(expectedPinCounts(['6S', '/']), {standing: 4, converted: 4});
    assert.deepEqual(expectedPinCounts(['X']), {standing: 0, converted: 0});
    assert.equal(deckIssue([0,0,0,0,0,0,0,0,0,1], ['9','-']), null);
    assert.equal(deckIssue([2,2,0,2,0,0,2,0,0,0], ['6','/']), null);
    assert.match(deckIssue([2,2,0,2,0,0,1,0,0,0], ['6','/']), /4 pins? hit/);
});

test('export matches a bowler and rejects incomplete pin decks', () => {
    const games = [0,1,2].map(() => ({inFrames: [...Array(9).fill(['X']), ['9','-']]}));
    const player = {player: 'ne1', games};
    const decks = games.map(() => [...Array(9).fill(null).map(() => Array(10).fill(0)), [0,0,0,0,0,0,0,0,0,1]]);
    const identity = {leagueId:'2627-fall-beer',teamId:'2627-fall-beer-18',week:12,date:'2026-11-19',playerId:'ne1',playerName:'Nick'};
    const entry = entryFromDecks(identity, player, decks);
    assert.deepEqual(entry.games[0].frames[9].standing, [10]);
    assert.equal(pinfallKey(entry), '2627-fall-beer/2627-fall-beer-18/12/ne1');
    assert.equal(validatePinfallFile({version:1, entries:[entry]}).entries.length, 1);
    assert.throws(() => validatePinfallFile({version:1, entries:[entry,entry]}), /Duplicate/);
    decks[1][9] = Array(10).fill(0);
    assert.throws(() => entryFromDecks(identity, player, decks), /Game 2, frame 10/);
});
