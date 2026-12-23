const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const {TeamLogo} = require('./load-source.cjs')('src/pages/components/team-logo.tsx');
const {teams, standings} = require('../public/data/beer-league.json');

const logo = name => renderToStaticMarkup(React.createElement(TeamLogo, {name}));

test('current standings and roster names have distinct matching team artwork', () => {
    const artwork = new Set();
    for (const team of teams) {
        const html = logo(team.name);
        assert.match(html, /data-team=/, team.name);
        assert.equal(html, logo(standings.find(row => row.number === team.number).name));
        artwork.add(html.replace(/data-team="[^"]+"/, ''));
    }
    assert.equal(artwork.size, teams.length);
});

test('team marks recognize historical aliases and handle unfamiliar names', () => {
    assert.equal(logo('Hookers & Bowl'), logo('Hookers Bowl'));
    assert.equal(logo('Gr8 Balls of Fir'), logo('Gr8 Balls of Fire'));
    assert.match(logo('New Team'), /data-letters="NT"/);
    for (const label of ['Substitute', 'Vacant team', 'Absent team (7)', 'Opponent TBD',
        'Team name unavailable (123)', 'Opponent to be determined']) {
        assert.equal(logo(label), '');
    }
});
