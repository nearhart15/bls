const test = require("node:test");
const assert = require("node:assert/strict");
const load = require("./load-source.cjs");
const { filterGames, frameStats, series, sd } = load(
  "src/pages/studio/model.ts",
);
const { buildFrames } = load("src/data/league/frame-scoring.ts");
const perfect = buildFrames([...Array(9).fill(["X"]), ["X", "X", "X"]]);
test("frame summaries exclude bonus balls and show missing spare opportunities", () => {
  const spares = buildFrames([...Array(9).fill(["9", "/"]), ["9", "/", "9"]]);
  assert.equal(frameStats(spares).single, 100);
  assert.equal(frameStats(perfect).strike, 100);
  assert.ok(Number.isNaN(frameStats(perfect).spare));
});
test("frame outcomes sum to all racks and conversion only counts attempts",()=>{
  const spare=buildFrames([...Array(9).fill(["9","/"]),["9","/","9"]])[0];
  const open=buildFrames(Array(10).fill(["8","-"]))[0];
  const result=frameStats([...Array(16).fill(perfect[0]),...Array(4).fill(spare),...Array(7).fill(open)]);
  assert.deepEqual([result.strikes,result.converted,result.opens,result.n,result.tries],[16,4,7,27,11]);
  assert.equal(result.spare.toFixed(1),"36.4");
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

test("Stat Lab starts on the latest season, keeps career available and omits game replay", async (t) => {
  const { restoreDom } = require("./dom-fixture.cjs").createTestDom({
    url: "https://example.test/",
  });
  const { act, createElement: h } = require("react");
  const root = require("react-dom/client").createRoot(
    document.getElementById("root"),
  );
  const { MemoryRouter, Routes, Route } = require("react-router");
  t.after(async () => {
    await act(async () => root.unmount());
    restoreDom();
  });
  require.extensions[".css"] = () => {};
  const { ThemeProvider, useTheme, designIds } = load(
    "src/pages/components/theme.tsx",
  );
  const { chartPalette } = load("src/pages/components/charts/chart-theme.ts");
  window.matchMedia = () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  });
  let settings;
  function ThemeControls() {
    settings = useTheme();
    return null;
  }
  t.mock.method(load("src/pages/studio/identity.ts"), "useStudioIdentity", (_archive,id)=>({id,other:"choose"}));
  let query;
  function Location() {
    query = new URLSearchParams(require("react-router").useLocation().search);
    return null;
  }
  const Studio = load("src/pages/studio/studio.tsx").default;
  const games = ["2025", "2026"].map((season, i) => ({
    season,
    league: season,
    date: season + "-09-01",
    id: "a",
    name: "Alex",
    slot: 1,
    score: 150 + i * 50,
    frames: [],
  }));
  t.mock.method(load("src/pages/studio/model.ts"), "loadGames", async () => ({
    games,
  }));
  await act(async () =>
    root.render(
      h(
        ThemeProvider,
        null,
        h(ThemeControls),
        h(
          MemoryRouter,
          { initialEntries: ["/studio/binbin/a"] },
          h(Location),
          h(
            Routes,
            null,
            h(Route, { path: "/studio/:source/:id", element: h(Studio) }),
          ),
        ),
      ),
    ),
  );
  const average = () =>
    document.querySelector(".night-stage strong").textContent;
  assert.equal(document.querySelector('[aria-label="Season"]').value, "2026");
  assert.equal(average(), "200.0");
  assert.doesNotMatch(document.body.textContent, /replay|open game/i);
  const buttons = [...document.querySelectorAll("button")];
  await act(async () =>
    buttons.find((b) => b.textContent === "Career").click(),
  );
  assert.equal(query.get("period"), "Career");
  assert.equal(average(), "175.0");
  for (const design of designIds) {
    await act(async () => settings.chooseDesign(design));
    for (const mode of ["light", "dark"]) {
      await act(async () => settings.chooseMode(mode));
      const lab = document.querySelector(".studio");
      const expected = chartPalette(mode, design).series;
      assert.equal(lab.style.getPropertyValue("--lab-primary"), expected[0]);
      assert.equal(lab.style.getPropertyValue("--lab-secondary"), expected[1]);
      assert.equal(average(), "175.0");
    }
  }
  await act(async () =>
    buttons.find((b) => b.textContent === "Season").click(),
  );
  assert.equal(average(), "200.0");
  await act(async () => buttons.find(b => b.textContent === "Custom").click());
  assert.equal(query.get("period"), "Custom");
  assert.equal(query.get("from"), "2026-09-01");
  assert.equal(query.get("to"), "2026-09-01");
  assert.equal(average(), "200.0");
});

test("race limits every bowler to ten games in playback order", () => {
  const {lastTenPerBowler} = load("src/pages/studio/model.ts");
  const games = Array.from({length:18}, (_,i)=>({id:"a",score:i}));
  games.splice(10,0,{id:"b",score:99});
  assert.deepEqual(lastTenPerBowler(games).map(g=>g.score),[8,9,99,10,11,12,13,14,15,16,17]);
});

test("histogram work scales linearly with comparison games", () => {
  const {Histogram} = load("src/pages/studio/charts.tsx");
  let reads=0;
  const b=Array.from({length:1000},()=>({get score(){reads++;return 170;}}));
  require("react-dom/server").renderToStaticMarkup(require("react").createElement(Histogram,{a:[{score:150,name:"A"}],b,rival:"Pool"}));
  assert.ok(reads < 200*b.length);
});
