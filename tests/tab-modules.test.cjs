const test = require('node:test');
const assert = require('node:assert/strict');
const {routeScreens} = require('./load-source.cjs')('src/pages/tab-modules.ts');

test('preload the route and matching nested screen for direct links', () => {
    assert.deepEqual(routeScreens('#/league/one/two', 'frame'), ['league', 'leagueDisplay', 'team']);
    assert.deepEqual(routeScreens('#/player/api-42', 'frame'), ['player', 'apiDetail']);
    assert.deepEqual(routeScreens('#/player/handicap', 'api'), ['player', 'handicap']);
    assert.deepEqual(routeScreens('#/player', 'api'), ['player', 'apiList']);
    assert.deepEqual(routeScreens('#/player/compare?source=frame', 'api'), ['player', 'compare']);
    assert.deepEqual(routeScreens('#/player/leaderboard?source=api', 'frame'), ['player', 'apiLeaderboard']);
    assert.deepEqual(routeScreens('#/missing', 'frame'), []);
});
