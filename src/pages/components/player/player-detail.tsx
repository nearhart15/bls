import {buildRivalryPath} from "../comparison/rivalry-data";
/*
 * Player profile dashboard
 */

import {type FC, useEffect, useState} from "react";
import {Link} from "react-router";
import PlayerScorecard from "./player-scorecard";
import {FrameLegend, FrameStrip} from "../league/frame-data";
import {Card, CardBody} from "react-bootstrap";

import type {
    AggregatedPlayerData,
    PlayerSliceStats,
    PlayerPerformanceSession,
} from "../../../data/player/player-aggregate";
import type {TeamPlayerGameScore} from "../../../data/league/league-matchup";
import type {PlayerStats} from "../../../data/player/player-stats";
import {
    AppearancesPanel,
    SeasonBreakdownTable,
} from "./player-detail-tables";
import {AllStatsPanel} from "./player-all-stats";
import {InsightsPanel} from "./player-insights";
import {playedGame} from "../../../data/league/played-game";
import PinfallHistory from "../pinfall/pinfall-history";
import {preferredPinfallScores, publishedPinfall, type PinfallEntry} from "../../../data/pinfall/pinfall-data";

const numberFormat = Intl.NumberFormat("en-US", {style: "decimal", maximumFractionDigits: 1});
const intFormat = Intl.NumberFormat("en-US", {style: "decimal", maximumFractionDigits: 0});

const RateBar: FC<{label: string; hits: number; attempts: number}> = ({label, hits, attempts}) => {
    const value = attempts ? hits / attempts * 100 : 0;
    return <div className="mb-3">
        <div className="d-flex justify-content-between gap-2 small">
            <span>{label}</span>
            <strong>{attempts ? numberFormat.format(value) + "% · " + hits + "/" + attempts : "—"}</strong>
        </div>
        <div className="progress mt-1" style={{height: 7}} aria-hidden="true">
            <div className="progress-bar" style={{width: value + "%"}}/>
        </div>
    </div>;
};

function ConversionRates({stats}: {stats: PlayerStats}) {
    const games = stats.firstBallCount / 10;
    return <>
        <p className="small text-body-secondary">Frames recorded for {games} of {stats.gameStats.count} games</p>
        <RateBar label="Strike" hits={stats.strikes.numerator} attempts={stats.strikes.denominator}/>
        <RateBar label="Spare" hits={stats.spares.numerator} attempts={stats.spares.denominator}/>
        <RateBar label="Single-pin spare" hits={stats.singlePinSpares.numerator} attempts={stats.singlePinSpares.denominator}/>
        <RateBar label="Clean games" hits={stats.cleanGames} attempts={games}/>
    </>;
}

const LeagueTrendChart: FC<{slices: PlayerSliceStats[]}> = ({slices}) => {
    const ordered = slices.filter(s => s.stats.gameStats.count > 0)
        .sort((a,b) => (a.lastBowled ?? 0) - (b.lastBowled ?? 0));
    return <div className="small">
        <p className="text-body-secondary">Scratch average out of 300 · oldest to newest by last game</p>
        {ordered.map(s => <div key={s.leagueId + "/" + s.teamId} className="mb-2">
            <div className="d-flex justify-content-between gap-2">
                <span>{s.leagueName} · {s.lastBowled ? dateFormat.format(s.lastBowled) : s.season}</span>
                <strong className="text-nowrap">{numberFormat.format(s.stats.gameStats.average)} · {s.stats.gameStats.count} games</strong>
            </div>
            <div className="progress mt-1" style={{height: 6}} aria-hidden="true">
                <div className="progress-bar" style={{width: s.stats.gameStats.average / 3 + "%"}}/>
            </div>
        </div>)}
    </div>;
};

const dateFormat = Intl.DateTimeFormat("en-US", {month: "short", day: "numeric", year: "numeric", timeZone: "UTC"});

function hasFrames(game: TeamPlayerGameScore) {
    return !game.blind && !game.vacant && game.frames.length === 10;
}

function SeriesFrames({games, high}: {games: TeamPlayerGameScore[]; high: number}) {
    const [choice, setSelected] = useState(0);
    const first = games.findIndex(playedGame);
    const selected = games[choice] && playedGame(games[choice]) ? choice : first;
    const next = games.findIndex((game, index) => index > selected && playedGame(game));
    const target = next < 0 ? first : next;
    return <>
        <div className="bb-game-picker sticky-top bg-body" role="group" aria-label="Select game">
            {games.map((game, i) => <button key={i} type="button" aria-pressed={i === selected}
                disabled={!playedGame(game)} onClick={() => { setSelected(i); }}>
                Game {i + 1}
                <strong>{game.blind ? "Absent" : game.vacant ? "Vacant" : playedGame(game) ? game.scratchScore : "—"}</strong>
            </button>)}
        </div>
        {games.map((game, i) => <div key={i} className="bb-frame-game" data-selected={i === selected}
            data-high={game.scratchScore === high} role="group" aria-label={"Game " + (i + 1)}>
            <div className="bb-frame-heading">
                <span>Game {i + 1}</span>
                {playedGame(game) && <strong>{game.scratchScore}</strong>}
            </div>
            {hasFrames(game) ? <FrameStrip frames={game.frames}/>
                : <span>{game.blind ? "Absent" : game.vacant ? "Vacant" : "No frame details recorded."}</span>}
        </div>)}
        {games.some(hasFrames) && <FrameLegend/>}
        <div className="bb-frame-controls">
            <span aria-live="polite">Game {selected + 1} of {games.length} · <strong>{games[selected].scratchScore}</strong></span>
            {target !== selected && <button type="button" className="btn btn-primary"
                onClick={() => { setSelected(target); }}>{next < 0 ? "First game" : "Next game"} <span aria-hidden="true">→</span></button>}
        </div>
    </>;
}

/** Browse the same dated records that feed the player's career statistics. */
export function PlayerFrameHistory({sessions,initialSeason}: {sessions: PlayerPerformanceSession[]; initialSeason?:string}) {
    const [seasonOnly,restrict]=useState(false);
    const history=sessions.filter(session=>session.games?.some(playedGame));
    const newest=history[0]?.season;
    const available=seasonOnly?history.filter(item=>item.season===newest):history;
    const [selected,setSelected]=useState(()=>initialSeason?Math.max(0,available.findIndex(item=>item.season===initialSeason)):0);
    const session = available[selected] ?? available[0];
    if (!session?.games) return null;
    const earlier = available.filter(item => session.leagueId && item.leagueId === session.leagueId && item.date < session.date);
    const priorHigh = Math.max(...earlier.map(item => item.stats.gameStats.max));
    const priorSeries = Math.max(...earlier.filter(item => item.stats.seriesStats.count).map(item => item.stats.seriesStats.max));
    return <section className="bb-frame-history" aria-label="BinBin scorecards">
        <header>
            <h2>Scorecard · {seasonOnly?newest:"All history"}</h2>
            <select className="form-select" aria-label="BinBin series" value={available.indexOf(session)}
                onChange={event => { setSelected(Number(event.target.value)); }}>
                {[...new Set(available.map(s=>s.season))].map(season=><optgroup key={season} label={season||"Other"}>{available.map((item, i) => item.season===season && <option key={i} value={i}>
                    {dateFormat.format(new Date(item.date))} · {item.leagueName}{item.week ? " · Week " + item.week : ""}{item.teamName ? " · " + item.teamName : ""}
                    {!item.games?.some(hasFrames) && " · Scores only"}
                </option>)}</optgroup>)}
            </select>
        </header>
        <div className="d-flex flex-wrap align-items-center gap-2 my-2">
            <button className="btn btn-outline-primary btn-sm" disabled={selected>=available.length-1} onClick={()=>{setSelected(selected+1);}}>Previous night</button>
            <button className="btn btn-outline-primary btn-sm" disabled={!selected} onClick={()=>{setSelected(selected-1);}}>Next night</button>
            {newest&&<label><input type="checkbox" checked={seasonOnly} onChange={e=>{restrict(e.target.checked);setSelected(0);}}/> {newest} only</label>}
        </div>
        <div className="bb-frame-summary">
            <span>BinBin · Scratch scores · {session.games.some(hasFrames) ? "Running total below each frame" : "Frame details unavailable"}</span>
            <span>Average <strong>{numberFormat.format(session.stats.gameStats.average)}</strong></span>
            <span>High <strong>{session.stats.gameStats.max}</strong></span>
            <span>{session.stats.seriesStats.count ? "Series" : "Pins bowled"} <strong>{numberFormat.format(session.stats.pinfall)}</strong></span>
        </div>
        {Number.isFinite(priorHigh) && priorHigh > 0 && session.stats.gameStats.max > priorHigh &&
            <small className="badge text-bg-primary">New recorded league high · game +{session.stats.gameStats.max - priorHigh}</small>}
        {Number.isFinite(priorSeries) && priorSeries > 0 && session.stats.seriesStats.count > 0 && session.stats.seriesStats.max > priorSeries &&
            <small className="badge text-bg-primary">New recorded league high · series +{session.stats.seriesStats.max - priorSeries}</small>}
        <SeriesFrames key={session.date + "-" + selected} games={session.games} high={session.stats.gameStats.max}/>
    </section>;
}

const PlayerDetail: FC<{data: AggregatedPlayerData}> = ({data}) => {

    const {player, careerStats, seasonStats, appearances, seasonSlicesFull, appearanceSlicesFull} = data;
    const current = seasonSlicesFull?.find(slice => slice.season && slice.stats.gameStats.count > 0);
    const [allFilters,setAllFilters]=useState<{period:string;league:string}>();
    const [periodKey, setPeriod] = useState(current?.season ?? "career");
    const overview = seasonSlicesFull?.find(slice=>slice.season===periodKey);
    const stats = overview?.stats ?? careerStats;
    const period = overview?.season ?? "Career";
    const displayName = player.name ?? player.id;
    const tracked = stats.firstBallCount / 10;
    const hasGames = stats.gameStats.count > 0;
    const [tab, setTab] = useState<"overview" | "all" | "insights">("overview");
    const [pinfall, setPinfall] = useState<{playerId: string; entries: PinfallEntry[]; failed?: boolean} | null>(null);
    useEffect(() => {
        let active = true;
        void publishedPinfall().then(file => {
            if (!active) return;
            const entries = file.entries.filter(item => item.playerId === player.id);
            setPinfall({playerId: player.id, entries});
        }).catch(() => { if (active) setPinfall({playerId: player.id, entries: [], failed: true}); });
        return () => { active = false; };
    }, [player.id]);
    const sessions = (data.performanceSessions ?? [])
        .filter(session => session.stats.gameStats.count > 0 && Number.isFinite(Date.parse(session.date)))
        .sort((a, b) => b.date.localeCompare(a.date) || a.leagueName.localeCompare(b.leagueName));
    const latestSession = sessions.find(s=>!overview||s.season===periodKey);
    const latestDate = latestSession ? new Date(latestSession.date + "T12:00:00").toLocaleDateString("en-US", {month: "short", day: "numeric", year: "numeric"}) : "";
    const pinfallData = pinfall?.playerId === player.id ? pinfall : null;
    const preferred = preferredPinfallScores(pinfallData?.entries ?? [], player.id, latestSession?.date);
    const blsLatest = preferred?.entry;
    const blsScores = preferred?.scores;
    return (
        <div className="bls-player-profile">
            <div className="bls-player-profile-main">
                <div className="bls-profile-hero">
                    <div className="bls-scope-pills mt-3" role="tablist" aria-label="Player views">
                        <button type="button" role="tab" aria-selected={tab === "overview"} className={`bls-scope-pill${tab === "overview" ? " is-active" : ""}`} onClick={() => { setTab("overview"); }}>
                            <span className="bls-scope-pill-label">Overview</span>
                            <span className="bls-scope-pill-sub">Dashboard</span>
                        </button>
                        <button type="button" role="tab" aria-selected={tab === "all"} className={`bls-scope-pill${tab === "all" ? " is-active" : ""}`} onClick={() => { setTab("all"); }}>
                            <span className="bls-scope-pill-label">All stats</span>
                            <span className="bls-scope-pill-sub">By season</span>
                        </button>
                        <button type="button" role="tab" aria-selected={tab === "insights"} className={`bls-scope-pill${tab === "insights" ? " is-active" : ""}`} onClick={() => { setTab("insights"); }}>
                            <span className="bls-scope-pill-label">Insights</span>
                            <span className="bls-scope-pill-sub">Compare two periods</span>
                        </button>
                    </div>
                </div>
                {tab==="overview" && <>
                {allFilters?.period.endsWith("-year")&&<p>Overview shows {period}. Your calendar year is saved under All stats.</p>}
                {current && <select aria-label="Overview timeframe" className="form-select w-auto d-inline-block me-2 mb-2" value={periodKey}
                    onChange={event => { setPeriod(event.target.value);setAllFilters(undefined); }}>
                    {seasonSlicesFull?.map(s=>s.season&&<option key={s.season} value={s.season}>{s===current&&"Current season · "}{s.season}</option>)}
                    <option value="career">Career</option>
                </select>}
                <Link className="btn btn-primary mb-2" to={"/studio/binbin/" + player.id+"?period="+encodeURIComponent(periodKey==="career"?"Career":periodKey)}>Explore interactive stats ↗</Link>
                <PlayerScorecard
                    name={displayName}
                    source={blsScores ? "BLS pinfall data" : "BinBin Data"}
                    context={overview ? "Season " + period : "All recorded leagues and seasons"}
                    rivalryPath={buildRivalryPath("frame", player.id, undefined, overview ? {mode: "season", season: overview.season} : {mode: "career"})}
                    recordsLabel={period + " records"}
                    records={[
                        {label: "Scratch average", value: hasGames ? numberFormat.format(stats.gameStats.average) : "—"},
                        {label: "Games bowled", value: intFormat.format(stats.gameStats.count)},
                        {label: "High game", value: hasGames ? intFormat.format(stats.gameStats.max) : "—"},
                        {label: "High series", value: stats.seriesStats.count > 0 ? intFormat.format(stats.seriesStats.max) : "—"},
                    ]}
                    latest={blsScores && blsLatest ? {
                        label: "Latest recorded outing",
                        context: new Date(blsLatest.date + "T12:00:00").toLocaleDateString("en-US", {month: "short", day: "numeric", year: "numeric"}) + " · Week " + blsLatest.week,
                        games: blsScores.map((score, i) => ({label: "Game " + (i + 1), score})),
                        total: blsScores.reduce((sum, score) => sum + score, 0),
                        average: blsScores.reduce((sum, score) => sum + score, 0) / blsScores.length,
                    } : latestSession ? {
                        label: "Latest recorded outing",
                        context: latestDate + " · " + latestSession.leagueName,
                        games: latestSession.stats.gameAverages.map((score, i) => ({
                            label: "Game " + (i + 1),
                            score: (latestSession.stats.gameAverageN[i] ?? 0) > 0 ? score : null,
                        })),
                        total: latestSession.stats.pinfall,
                        average: latestSession.stats.gameStats.average,
                    } : null}
                />
                <PlayerFrameHistory key={player.id+periodKey} sessions={sessions} initialSeason={overview?.season}/>
                {pinfallData?.failed ? <p role="status">Pin leaves could not be loaded. Refresh to retry.</p> : <PinfallHistory entries={pinfallData?.entries ?? []} />}
                </>}
                {tab === "insights" && (
                    <InsightsPanel name={displayName} sessions={data.performanceSessions ?? []} />
                )}
                {tab === "all" && (
                    <AllStatsPanel initialPeriod={allFilters?.period??periodKey} initialLeague={allFilters?.league}
                        onFilters={(period,league)=>{setAllFilters({period,league});if(!period.endsWith("-year"))setPeriod(period);}}
                        careerStats={careerStats}
                        seasonSlicesFull={seasonSlicesFull ?? []}
                        appearanceSlicesFull={appearanceSlicesFull ?? []}
                        appearances={appearances}
                    />
                )}
                {tab === "overview" && <>
                <div className="row g-3 mb-3">
                    <div className="col-md-5">
                        <Card className="bls-profile-card bls-kpi-hero h-100">
                            <div className="bls-profile-card-head">{period} highlight</div>
                            <CardBody>
                                <div className="bls-kpi-big">{hasGames ? numberFormat.format(stats.gameStats.average) : "--"}</div>
                                <div className="bls-kpi-big-label">Scratch average</div>
                                <div className="row g-2 mt-3">
                                    <div className="col-6 col-lg-4"><div className="bls-kpi-mini"><div className="bls-kpi-mini-val">{stats.gameStats.count || "--"}</div><div className="bls-kpi-mini-lbl">Games</div></div></div>
                                    <div className="col-6 col-lg-4"><div className="bls-kpi-mini"><div className="bls-kpi-mini-val">{stats.games200}</div><div className="bls-kpi-mini-lbl">200+ Games</div></div></div>
                                    <div className="col-6 col-lg-4"><div className="bls-kpi-mini"><div className="bls-kpi-mini-val">{tracked ? stats.cleanGames : "—"}</div><div className="bls-kpi-mini-lbl">Clean Games</div></div></div>
                                    <div className="col-6 col-lg-4"><div className="bls-kpi-mini"><div className="bls-kpi-mini-val">{tracked ? stats.hungCount : "—"}</div><div className="bls-kpi-mini-lbl">Got Hung</div></div></div>
                                    <div className="col-6 col-lg-4"><div className="bls-kpi-mini"><div className="bls-kpi-mini-val">{tracked ? stats.turkeyCount : "—"}</div><div className="bls-kpi-mini-lbl">Turkeys</div></div></div>
                                </div>
                            </CardBody>
                        </Card>
                    </div>
                    <div className="col-md-7">
                        <Card className="bls-profile-card h-100">
                            <div className="bls-profile-card-head">League trend</div>
                            <CardBody>
                                {appearances.some((a) => (a.stats?.gameStats.count ?? 0) > 0)
                                    ? <LeagueTrendChart slices={(appearanceSlicesFull ?? []).filter(slice => !overview || slice.season === overview.season)} />
                                    : <p className="text-body-secondary mb-0 fs-sm">Not enough league history for a trend chart.</p>}
                            </CardBody>
                        </Card>
                    </div>
                </div>
                <div className="row g-3 mb-3">
                    <div className="col-lg-7">
                        <Card className="bls-profile-card">
                            <div className="bls-profile-card-head">{displayName} · conversion rates</div>
                            <CardBody><ConversionRates stats={stats} /></CardBody>
                        </Card>
                    </div>
                    <div className="col-lg-5">
                        <Card className="bls-profile-card h-100">
                            <div className="bls-profile-card-head">{period} snapshot</div>
                            <CardBody>
                                <div className="bls-radar-callouts">
                                    <div><strong>{intFormat.format(stats.pinfall)}</strong><span>Total pins</span></div>
                                    <div><strong>{stats.gameStats.count ? numberFormat.format(stats.games200 / stats.gameStats.count * 100) + "%" : "—"}</strong><span>Games of 200+</span></div>
                                    <div><strong>{tracked ? (stats.turkeyCount / tracked).toFixed(2) : "—"}</strong><span>Turkeys per tracked game</span></div>
                                    <div><strong>{tracked ? numberFormat.format(stats.firstBallAverage) : "—"}</strong><span>First ball average</span></div>
                                </div>
                                <p className="small text-body-secondary mt-3">{tracked ? stats.turkeyCount + " turkeys in " + tracked + " tracked games" : "No recorded frames"}</p>
                            </CardBody>
                        </Card>
                    </div>
                </div>
                <div className="row g-3 mb-3">
                    <div className="col-lg-6"><SeasonBreakdownTable seasons={seasonStats} /></div>
                    <div className="col-lg-6"><AppearancesPanel appearances={appearances} /></div>
                </div>
                </>}
            </div>
        </div>
    );
};

export default PlayerDetail;
