import { useEffect, useState, type CSSProperties } from "react";
import { useTheme } from "../components/theme";
import { chartPalette } from "../components/charts/chart-theme";
import { rememberPair, useStudioIdentity } from "./identity";
import { Link, useParams, useSearchParams, useNavigate } from "react-router";
import {
  loadGames,
  type Game,
  avg,
  sd,
  pct,
  fmt,
  frameStats,
  filterGames, lastTenPerBowler,
} from "./model";
import { Timeline, Heat, Histogram, Radar, Duel, Slots } from "./charts";
import {seasonRosterFetcher, type SeasonRoster} from "../../data/player/api-player-history";
import { Leaves, Race } from "./play";
import "./studio.css";

export default function Studio() {
  const { source, id } = useParams();
  return <Source key={source} source={source ?? "binbin"} id={id ?? ""} />;
}
function Source({ source, id }: { source: string; id: string }) {
  const identity = useStudioIdentity(source === "archive", id);
  const [result, store] = useState<Awaited<ReturnType<typeof loadGames>>>(),
    [error, fail] = useState(false),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;

    void loadGames(source ?? "binbin")
      .then((data) => {
        if (active) store(data);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [source, attempt]);
  if (error || result?.games.length === 0)
    return (
      <div role="alert">
        Scoring data unavailable.{" "}
        <button
          onClick={() => {
            store(undefined);
            fail(false);
            retry(attempt + 1);
          }}
        >
          Retry
        </button>
      </div>
    );
  if (!result) return <div role="status">Loading recorded games…</div>;
  return (
    <Dashboard
      key={source + ":" + identity.id}
      other={identity.other}
      requestedName={identity.name}
      games={result.games}
      id={identity.id}
      archive={source === "archive"}
      pinError={result.pinError}
    />
  );
}
const tabs = ["Overview", "Frames", "Compare", "Season race"];
function Dashboard({
  other,
  requestedName,
  games,
  id,
  archive,
  pinError,
}: {
  other: string;
  requestedName?: string;
  games: Game[];
  id: string;
  archive: boolean;
  pinError: boolean;
}) {
  const { theme, design } = useTheme();
  const { series } = chartPalette(theme, design);
  const palette = {
    "--lab-primary": series[0],
    "--lab-secondary": series[1],
    "--lab-third": series[2],
    "--lab-rival": series[3],
  } as CSSProperties;
  const people = [...new Map(games.map((g) => [g.id, g.name]))].sort((a, b) =>
    a[1].localeCompare(b[1]),
  );
  const all = games.filter((g) => g.id === id);
  const seasons = Array.from(
    new Map(all.map((g) => [g.league, g.season])),
  ).reverse();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [roster, setRoster] = useState<SeasonRoster>();
  useEffect(() => {
    if (archive) void seasonRosterFetcher().then(setRoster).catch(() => undefined);
  }, [archive]);
  const [search, setSearch] = useState("");
  const period = params.get("period");
  const seasonHint = params.get("season");
  const range = ["Career", "Custom", "Last 10 games", "Last 5 weeks"].find(r => r === period) ?? "Season";
  const season = seasons.find(([k]) => k === seasonHint)?.[0] ??
    seasons.find(([, name]) => period && name.endsWith(period))?.[0] ?? seasons[0]?.[0] ?? "";
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const reversed = Boolean(range === "Custom" && from && to && from > to);
  function changeRange(next: string, selected = season, first?: string, last?: string) {
    const query = new URLSearchParams(params);
    query.set("period", next);
    query.set("season", selected);
    if (next === "Custom") {
      const dates = all.filter(g => g.league === selected);
      query.set("from", first ?? dates[0]?.date ?? "");
      query.set("to", last ?? dates[dates.length - 1]?.date ?? "");
    } else {
      query.delete("from");
      query.delete("to");
    }
    setParams(query, {replace:true, preventScrollReset:true});
  }
  const [rivalQuery,filterRival]=useState("");
  const rivalMatches=people.filter(([k,n])=>k!==id&&n.toLowerCase().includes(rivalQuery.trim().toLowerCase()));
  const [against, compare] = useState(""),
    [tab, view] = useState(tabs[0]);
  const a = filterGames(all, range, season, from, to);
  const otherSeason = against.startsWith("season:"),
    pool = against === "pool";
  const b = !against
    ? []
    : otherSeason
      ? all.filter((g) => g.league === against.slice(7))
      : pool
        ? games.filter(
            (g) =>
              g.id !== id &&
              g.date >= a[0]?.date &&
              g.date <= a[a.length - 1]?.date &&
              a.some((p) => p.league === g.league),
          )
        : filterGames(
            games.filter((g) => g.id === against),
            range,
            season,
            from,
            to,
          );
  const rival = pool
    ? "Other bowlers"
    : otherSeason
      ? b[0]?.season
      : b[0]?.name;
  const data = { a, b, rival };
  const context = [id, range, season, from, to, against].join("/");
  const frames = a.flatMap((g) => g.frames),
    stats = frameStats(frames);
  const go = (t: string) => {
    view(t);
    document
      .getElementById("studio-panels")
      ?.scrollIntoView({ block: "start" });
  };
  const first = avg(a.filter((g) => g.slot === 1)),
    last = avg(a.filter((g) => g.slot === 3));
  const delta = avg(a.slice(-10)) - avg(a.slice(-20, -10));
  const periodQuery = new URLSearchParams({
    period: range,
    ...(range === "Season" ? { season } : {}),
    ...(range === "Custom" ? { from, to } : {}),
  });
  const cross = new URLSearchParams(periodQuery);
  if (range === "Season" && season !== seasons[0]?.[0] && a.length) {
    cross.set("period", "Custom");
    cross.set("from", a[0].date);
    cross.set("to", a[a.length - 1].date);
  }
  if (other === "choose" && all.length) {
    cross.set("match", id);
    cross.set("name", all[0].name);
  }
  const otherUrl =
    "/studio/" +
    (archive ? "binbin/" : "archive/") +
    encodeURIComponent(other) +
    "?" +
    cross.toString();
  const leagues = new Set(a.map((g) => g.league));
  const competitors =
    !a.length || tab !== "Season race"
      ? []
      : games.filter(
          (g) =>
            leagues.has(g.league) &&
            (range === "Career" ||
              range === "Season" ||
              (range === "Custom"
                ? (!from || g.date >= from) && (!to || g.date <= to)
                : g.date >= a[0].date && g.date <= a[a.length - 1].date)) &&
            (g.id !== id || a.includes(g)),
        );
  const frameNotice = (
    <p>
      {frames.length / 10} of {a.length} games have frame detail. Rates use the
      first rack in each frame, excluding fill balls.{" "}
      {archive &&
        "The archive supplies individual scores only. Open BinBin for frame analysis."}
    </p>
  );
  return (
    <section className="studio" aria-label="Stat Lab" style={palette}>
      <header>
        <div className="line">
          <div>
            <small>STAT LAB</small>
            <h1>{all[0]?.name ?? "Choose a bowler"}</h1>
          </div>
          <div className="tools">
            <Link
              to={
                archive ? otherUrl : "/studio/binbin/" + encodeURIComponent(id)
              }
              aria-current={!archive ? "page" : undefined}
            >
              BinBin
            </Link>
            <Link
              to={
                !archive
                  ? otherUrl
                  : "/studio/archive/" + encodeURIComponent(id)
              }
              aria-current={archive ? "page" : undefined}
            >
              A.B.C. archive
            </Link>
          </div>
        </div>
        <div className="line">
          <input
            type="search"
            placeholder="Filter bowlers"
            aria-label="Filter bowlers"
            className="form-control w-auto"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
            }}
          />
          <select
            aria-label="Bowler"
            value={id}
            onChange={(e) => {
              const match = params.get("match");
              if (match && id === "choose")
                rememberPair(archive, e.target.value, match);
              void navigate(
                "/studio/" +
                  (archive ? "archive/" : "binbin/") +
                  encodeURIComponent(e.target.value) +
                  "?" +
                  periodQuery.toString(),
              );
            }}
          >
            {!all.length && <option value={id}>Choose a bowler</option>}
            {people
              .filter(
                ([k, n]) =>
                  k === id ||
                  n.toLowerCase().includes(search.trim().toLowerCase()),
              )
              .map(([k, n]) => (
                <option key={k} value={k}>
                  {n}
                </option>
              ))}
          </select>
          {search.trim()&&!people.some(([,n])=>n.toLowerCase().includes(search.trim().toLowerCase()))&&<small role="status">No matches{all.length?" · Still viewing "+all[0].name:""}</small>}
          <small>
            {archive
              ? "A.B.C. sheets and LeagueSecretary recaps"
              : "BinBin · Recorded leagues"}{" "}
            ·{" "}
            {all.length
              ? "Last game here · " + all[all.length - 1].date
              : "Select a bowler"}
          </small>
        </div>
      </header>
      {!all.length ? (
        <article role="status">
          {params.has("match")
            ? "Choose the matching bowler for " +
              (params.get("name") ?? "this player") +
              ". Your selection links the two profiles in this browser."
            : (requestedName ?? "This bowler") +
              " has no linked games here. Search for a bowler to begin."}
        </article>
      ) : (
        <>
          <div className="filters">
            <div className="tools">
              {[
                "Season",
                "Last 10 games",
                "Last 5 weeks",
                "Custom",
                "Career",
              ].map((r) => (
                <button
                  key={r}
                  aria-pressed={range === r}
                  onClick={() => {
                    if (range !== r) changeRange(r);
                  }}
                >
                  {r}
                </button>
              ))}
              {range === "Season" && (
                <select
                  aria-label="Season"
                  value={season}
                  onChange={(e) => {
                    changeRange("Season", e.target.value);
                  }}
                >
                  {seasons.map(([k, n]) => (
                    <option key={k} value={k}>
                      {n}
                    </option>
                  ))}
                </select>
              )}
              {range === "Custom" && (
                <>
                  <label>
                    From{" "}
                    <input
                      type="date"
                      value={from}
                      onChange={(e) => {
                        changeRange("Custom", season, e.target.value, to);
                      }}
                    />
                  </label>
                  <label>
                    To{" "}
                    <input
                      type="date"
                      value={to}
                      aria-invalid={reversed}
                      onChange={(e) => {
                        changeRange("Custom", season, from, e.target.value);
                      }}
                    />
                  </label>
                </>
              )}
            </div>
            {against && (
              <p>
                {b.length
                  ? rival +
                    " · " +
                    b.length +
                    " games · " +
                    b[0].date +
                    " – " +
                    b[b.length - 1].date
                  : "No comparison games for this range."}{" "}
                {pool && "Pooled within selected leagues and dates."}
              </p>
            )}
          </div>
          {!a.length ? (
            <article>
              {reversed ? <span role="alert">The end date must be on or after the start date.</span> :
                "No games in this range. Choose a different bowler or date range."}
            </article>
          ) : (
            <>
              <div className="kpis">
                {[
                  ["Games", a.length],
                  ["Average", fmt(avg(a))],
                  ["High game", Math.max(...a.map((g) => g.score))],
                  ["σ · Typical score variation", fmt(sd(a))],
                  ["First-ball strikes", pct(stats.strike)],
                  ["Clean frames", pct(stats.clean)],
                ].map(([n, v]) => (
                  <div key={n}>
                    <small>{n}</small>
                    <strong>{v}</strong>
                  </div>
                ))}
              </div>
              <p>
                {a[0].date} – {a[a.length - 1].date} · {frames.length / 10}{" "}
                games with frames · {a.filter((g) => g.decks).length} with pin
                positions {pinError && " · Pin file unavailable"}
              </p>
              <div id="studio-panels">
                <nav className="tools" aria-label="Stat Lab views">
                  {tabs.filter(t=>t!=="Frames"||!archive).map((t) => (
                    <button
                      key={t}
                      aria-pressed={tab === t}
                      onClick={() => {
                        view(t);
                      }}
                    >
                      {t}
                    </button>
                  ))}
                </nav>
                {archive && (
                  <p>
                    Frame details are unavailable in the score archive.{" "}
                    <Link to={otherUrl}>
                      {other === "choose"
                        ? "Find this bowler in BinBin"
                        : "View BinBin games"}
                    </Link>
                  </p>
                )}
                <div key={context + tab} className="grid panels">
                  {tab === "Overview" && (
                    <>
                      <Timeline {...data} />
                      <div className="insights wide">
                        <button
                          onClick={() => {
                            go("Compare");
                          }}
                        >
                          <small>
                            {a.length >= 20
                              ? "Last 10 vs prior 10"
                              : "Scoring range"}{" "}
                            ↗
                          </small>
                          <strong>
                            {a.length >= 20
                              ? (delta >= 0 ? "+" : "") + fmt(delta) + " pins"
                              : Math.min(...a.map((g) => g.score)) +
                                " – " +
                                Math.max(...a.map((g) => g.score))}
                          </strong>
                        </button>
                        {!archive&&<button
                          onClick={() => {
                            go("Frames");
                          }}
                        >
                          <small>Spare opportunities ↗</small>
                          <strong>
                            {stats.tries
                              ? pct(stats.spare) + " of " + stats.tries
                              : frames.length
                                ? "No attempts recorded"
                                : "Frames unavailable"}
                          </strong>
                        </button>}
                        <button
                          onClick={() => {
                            document.getElementById("slots")?.scrollIntoView();
                          }}
                        >
                          <small>Game 3 vs game 1 ↘</small>
                          <strong>
                            {Number.isFinite(last - first)
                              ? (last >= first ? "+" : "") +
                                fmt(last - first) +
                                " pins"
                              : "Needs both games"}
                          </strong>
                        </button>
                      </div>
                      <Histogram {...data} />
                      <div id="slots">
                        <Slots {...data} />
                      </div>
                    </>
                  )}
                  {tab === "Frames" && (
                    <>
                      <div className="wide">{frameNotice}</div>
                      {frames.length > 0 && <Heat gs={a} title={a[0].name} />}
                      {b.some((g) => g.frames.length) && (
                        <Heat gs={b} title={rival} />
                      )}
                      <Leaves {...data} />
                    </>
                  )}
                  {tab === "Compare" && (
                    <>
                      <article className="wide">
                        <input type="search" className="form-control mb-2" aria-label="Search comparison bowlers" placeholder="Search comparison bowlers" value={rivalQuery} onChange={e=>{filterRival(e.target.value);}}/>
                        {rivalQuery.trim()&&<small role="status">{rivalMatches.length? rivalMatches.length+" matching bowlers":"No matching bowlers"}{against&&rival?" · Still comparing with "+rival:""}</small>}
                        <select
                          aria-label="Compare with"
                          value={against}
                          onChange={(e) => {
                            compare(e.target.value);filterRival("");
                          }}
                        >
                          <option value="">Compare with…</option>
                          <option value="pool">
                            Other bowlers · same leagues
                          </option>
                          <optgroup label="Full seasons">
                            {seasons.map(([k, n]) => (
                              <option key={k} value={"season:" + k}>
                                {n}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="Bowlers">
                            {people
                              .filter(person=>person[0]===against||rivalMatches.includes(person))
                              .map(([k, n]) => (
                                <option key={k} value={k}>
                                  {n}
                                </option>
                              ))}
                          </optgroup>
                        </select>
                        <h2>
                          {rival
                            ? a[0].name + " vs " + rival
                            : "Choose a comparison"}
                        </h2>
                        {frameNotice}
                        {a.length >= 20 && (
                          <p>
                            Most recent 10 games · {fmt(avg(a.slice(-10)))}{" "}
                            average · Previous 10 ·{" "}
                            {fmt(avg(a.slice(-20, -10)))}
                          </p>
                        )}
                      </article>
                      <Radar {...data} />
                      {b.length > 0 && <Duel {...data} />}
                      <Histogram {...data} />
                      <Timeline {...data} />
                      {b.length > 0 && !pool && (
                        <Timeline a={b} b={[]} rival="" />
                      )}
                      {frames.length > 0 && <Heat gs={a} title={a[0].name} />}
                      {b.some((g) => g.frames.length) && (
                        <Heat gs={b} title={rival} />
                      )}
                    </>
                  )}
                  {tab === "Season race" && (
                    <>
                      <p className="wide">
                        {range === "Season" ? "Individual results for " + a[0].season :
                          range === "Last 10 games" ? "Up to ten most recent games per bowler in the selected leagues and date window." :
                          "Playback includes other bowlers’ recorded games within the selected leagues and date window."}
                      </p>
                      <Race key={context} games={range === "Last 10 games" ? lastTenPerBowler(competitors) : competitors} id={id}
                        roster={archive && range === "Season" && roster?.season === season ? roster : undefined} />
                    </>
                  )}
                </div>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
