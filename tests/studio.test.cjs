const test = require("node:test");
const assert = require("node:assert/strict");
const load = require("./load-source.cjs");
const { filterGames, progress, frameStats, series, sd } = load(
  "src/pages/studio/model.ts",
);
const { buildFrames } = load("src/data/league/frame-scoring.ts");
const perfect = buildFrames([...Array(9).fill(["X"]), ["X", "X", "X"]]);
test("replay waits for pending bonus rolls and ends at the exact score", () => {
  assert.deepEqual(progress(perfect, 2), { settled: 0, total: 0, max: 300 });
  assert.deepEqual(progress(perfect, 3), { settled: 1, total: 30, max: 300 });
  assert.deepEqual(progress(perfect, 10), {
    settled: 10,
    total: 300,
    max: 300,
  });
  const spares = buildFrames([...Array(9).fill(["9", "/"]), ["9", "/", "9"]]);
  assert.deepEqual(progress(spares, 1), { settled: 0, total: 0, max: 290 });
  assert.equal(progress(spares, 10).total, 190);
  assert.equal(frameStats(spares).single, 100);
  assert.equal(frameStats(perfect).strike, 100);
  assert.ok(Number.isNaN(frameStats(perfect).spare));
});
test("date filters include endpoints, count games separately and exclude incomplete series", () => {
  const games = Array.from({ length: 12 }, (_, i) => ({
    date: ["2026-01-01", "2026-01-08", "2026-01-29", "2026-02-05"][
      Math.floor(i / 3)
    ],
    score: 170 + i,
    league: "fall",
    id: "a",
  }));
  assert.equal(filterGames(games, "Last 5 weeks").length, 9);
  assert.equal(
    filterGames(games, "Custom", "", "2026-01-08", "2026-01-29").length,
    6,
  );
  assert.equal(filterGames(games, "Season", "fall").length, 12);
  const ten = filterGames(games, "Last 10 games");
  assert.equal(ten.length, 10);
  assert.deepEqual(series(ten), [522, 531, 540]);
  assert.equal(sd([{ score: 170 }, { score: 190 }]), 10);
});
