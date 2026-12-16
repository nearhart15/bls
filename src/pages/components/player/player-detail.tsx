import {buildRivalryPath} from "../comparison/rivalry-data";
import {radarOptions} from "../charts/radar-options";
/*
 * Player profile dashboard
 */

import {type FC, useEffect, useState} from "react";
import PlayerScorecard from "./player-scorecard";
import {FrameLegend, FrameStrip, RecordedGame} from "../league/frame-data";
import Chart from "../charts/safe-chart";
import type {ApexOptions} from "apexcharts";
import {Card, CardBody} from "react-bootstrap";

import type {
    AggregatedPlayerData,
    PlayerLeagueAppearance,
    PlayerPerformanceSession,
} from "../../../data/player/player-aggregate";
import type {TeamPlayerGameScore} from "../../../data/league/league-matchup";
import type {PlayerStats} from "../../../data/player/player-stats";
import {useTheme} from "../theme";
import {chartPalette} from "../charts/chart-theme";
import {useIsNarrow} from "../use-viewport";
import {
    AppearancesPanel,
    SeasonBreakdownTable,
} from "./player-detail-tables";
import {AllStatsPanel} from "./player-all-stats";
import {InsightsPanel} from "./player-insights";
import PracticeHistory from "../practice/practice-history";
import PinfallHistory from "../pinfall/pinfall-history";
import {preferredPinfallScores, publishedPinfall, type PinfallEntry} from "../../../data/pinfall/pinfall-data";

const numberFormat = Intl.NumberFormat("en-US", {style: "decimal", maximumFractionDigits: 1});
const intFormat = Intl.NumberFormat("en-US", {style: "decimal", maximumFractionDigits: 0});

function pct(rg: {numerator: number; denominator: number; pct: number}): number {
    if (rg.denominator <= 0) return 0;
    return Math.round(rg.pct * 1000) / 10;
}

function avgScore(avg: number): number {
    return Math.max(0, Math.min(100, ((avg - 140) / 80) * 100));
}

function countScore(count: number, games: number): number {
    return Math.max(0, Math.min(100, (count / Math.max(1, games)) * 100));
}


interface RadialProps {
    label: string;
    value: number;
    display: string;
    color: string;
}

const RadialStat: FC<RadialProps> = ({label, value, display, color}) => {
    const {theme, design} = useTheme();
    const palette = chartPalette(theme, design);
    const pctVal = Math.min(100, value);
    const options: ApexOptions = {
        chart: {type: "radialBar", sparkline: {enabled: true}, background: "transparent"},
        plotOptions: {
            radialBar: {
                startAngle: -135, endAngle: 135, hollow: {size: "62%"},
                track: {background: palette.track, strokeWidth: "100%"},
                dataLabels: {
                    name: {show: false},
                    value: {show: true, fontSize: "1.05rem", fontWeight: 700, color: palette.textStrong, offsetY: 6, formatter: () => display},
                },
            },
        },
        colors: [color],
        stroke: {lineCap: "round"},
        labels: [label],
    };
    return (
        <div className="bls-radial-stat">
            <Chart options={options} series={[pctVal]} type="radialBar" height={120} width={120} />
            <div className="bls-radial-label">{label}</div>
        </div>
    );
};

const CareerRadar: FC<{stats: PlayerStats}> = ({stats}) => {
    const {theme, design} = useTheme();
    const narrow = useIsNarrow();
    const games = Math.max(1, stats.gameStats.count);
    const displayVals = [
        numberFormat.format(stats.gameStats.average),
        `${pct(stats.strikes)}%`,
        `${pct(stats.spares)}%`,
        String(stats.hungCount),
        String(stats.turkeyCount),
        String(stats.games200),
    ];
    const categories = narrow
        ? ["Avg", "Strike %", "Spare %", "Hung", "Turkey", "200+"]
        : [
              `${displayVals[0]} Average`,
              `${displayVals[1]} Strike %`,
              `${displayVals[2]} Spare %`,
              `${displayVals[3]} Got Hung`,
              `${displayVals[4]} Turkeys`,
              `${displayVals[5]} 200+ Games`,
          ];
    const seriesVals = [
        avgScore(stats.gameStats.average),
        pct(stats.strikes),
        pct(stats.spares),
        countScore(stats.hungCount, games),
        countScore(stats.turkeyCount, games),
        countScore(stats.games200, games),
    ];
    const chartHeight = narrow ? 280 : 360;
    const options = radarOptions(theme, narrow, categories, displayVals, 0.2, design);
    return (
        <div className="bls-radar-wrap">
            <Chart key={narrow ? "radar-sm-v3" : "radar-lg-v3"} options={options} series={[{name: "Career", data: seriesVals}]} type="radar" height={chartHeight} width="100%" />
            <div className="bls-radar-callouts">
                <div><strong>{numberFormat.format(stats.gameStats.average)}</strong><span>Average</span></div>
                <div><strong>{stats.cleanGames}</strong><span>Clean Games</span></div>
                <div><strong>{stats.hungCount}</strong><span>Got Hung</span></div>
                <div><strong>{stats.turkeyCount}</strong><span>Turkeys</span></div>
                <div><strong>{stats.games200}</strong><span>200+ Games</span></div>
                <div><strong>{intFormat.format(stats.pinfall)}</strong><span>Pinfall</span></div>
            </div>
        </div>
    );
};

const LeagueTrendChart: FC<{appearances: PlayerLeagueAppearance[]}> = ({appearances}) => {
    const {theme, design} = useTheme();
    const palette = chartPalette(theme, design);
    const ordered = [...appearances]
        .filter((a) => (a.stats?.gameStats.count ?? 0) > 0)
        .sort((a, b) => a.season.localeCompare(b.season) || a.leagueName.localeCompare(b.leagueName));
    if (ordered.length < 1) return null;
    const nameCounts = new Map<string, number>();
    for (const a of ordered) nameCounts.set(a.leagueName, (nameCounts.get(a.leagueName) ?? 0) + 1);
    const labels = ordered.map((a) => nameCounts.get(a.leagueName)! > 1 ? `${a.leagueName} (${a.season})` : a.leagueName);
    const options: ApexOptions = {
        chart: {type: "area", background: "transparent", toolbar: {show: false}, fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'},
        theme: {mode: theme},
        colors: [palette.series[0], palette.series[2]],
        dataLabels: {enabled: false},
        stroke: {curve: "smooth", width: 3},
        fill: {type: "gradient", gradient: {shadeIntensity: 0.4, opacityFrom: 0.45, opacityTo: 0.05}},
        grid: {borderColor: palette.grid, strokeDashArray: 3},
        xaxis: {categories: labels, labels: {show: false}, axisBorder: {show: false}, axisTicks: {show: false}},
        yaxis: [
            {title: {text: "Average", style: {color: palette.series[0], fontSize: "11px"}}, labels: {style: {colors: palette.text, fontSize: "11px"}, formatter: (v) => Math.round(v).toString()}},
            {opposite: true, title: {text: "Games", style: {color: palette.series[2], fontSize: "11px"}}, labels: {style: {colors: palette.text, fontSize: "11px"}, formatter: (v) => Math.round(v).toString()}},
        ],
        legend: {position: "top", horizontalAlign: "right", labels: {colors: palette.text}},
        tooltip: {theme},
    };
    return (
        <Chart options={options} series={[
            {name: "Average", type: "area", data: ordered.map((a) => Math.round((a.stats?.gameStats.average ?? 0) * 10) / 10)},
            {name: "Games", type: "column", data: ordered.map((a) => a.stats?.gameStats.count ?? 0)},
        ]} type="area" height={220} width="100%" />
    );
};

const dateFormat = Intl.DateTimeFormat("en-US", {month: "short", day: "numeric", year: "numeric", timeZone: "UTC"});

function hasFrames(game: TeamPlayerGameScore) {
    return !game.blind && !game.vacant && game.frames.length === 10;
}

function SeriesFrames({games, high}: {games: TeamPlayerGameScore[]; high: number}) {
    const [choice, setSelected] = useState(0);
    const first = games.findIndex(hasFrames);
    const selected = games[choice] && hasFrames(games[choice]) ? choice : first;
    const next = games.findIndex((game, index) => index > selected && hasFrames(game));
    const target = next < 0 ? first : next;
    return <>
        <div className="bb-game-picker" role="group" aria-label="Select game">
            {games.map((game, i) => <button key={i} type="button" aria-pressed={i === selected}
                disabled={!hasFrames(game)} onClick={() => { setSelected(i); }}>
                Game {i + 1}
                <strong>{game.blind ? "Absent" : game.vacant ? "Vacant" : game.hasRecordedScore || hasFrames(game) ? game.scratchScore : "—"}</strong>
            </button>)}
        </div>
        {games.map((game, i) => <div key={i} className="bb-frame-game" data-selected={i === selected}
            data-high={game.scratchScore === high} role="group" aria-label={"Game " + (i + 1)}>
            <div className="bb-frame-heading">
                <span>Game {i + 1}</span>
                {!game.blind && !game.vacant && (game.hasRecordedScore || hasFrames(game)) && <strong>{game.scratchScore}</strong>}
            </div>
            {hasFrames(game) ? i === selected ? <RecordedGame frames={game.frames} score={game.scratchScore}/> : <FrameStrip frames={game.frames}/>
                : <span>{game.blind ? "Absent" : game.vacant ? "Vacant" : "No frame details recorded."}</span>}
        </div>)}
        <FrameLegend/>
        <div className="bb-frame-controls">
            <span aria-live="polite">Game {selected + 1} of {games.length} · <strong>{games[selected].scratchScore}</strong></span>
            {target !== selected && <button type="button" className="btn btn-primary"
                onClick={() => { setSelected(target); }}>{next < 0 ? "First game" : "Next game"} <span aria-hidden="true">→</span></button>}
        </div>
    </>;
}

/** Browse the same dated records that feed the player's career statistics. */
export function PlayerFrameHistory({sessions}: {sessions: PlayerPerformanceSession[]}) {
    const [selected, setSelected] = useState(0);
    const available = sessions.filter(session => session.games?.some(hasFrames));
    const session = available[selected] ?? available[0];
    if (!session?.games) return null;
    const earlier = available.filter(item => session.leagueId && item.leagueId === session.leagueId && item.date < session.date);
    const priorHigh = Math.max(...earlier.map(item => item.stats.gameStats.max));
    const priorSeries = Math.max(...earlier.filter(item => item.stats.seriesStats.count).map(item => item.stats.seriesStats.max));
    return <section className="bb-frame-history" aria-label="BinBin scorecards">
        <header>
            <h2>Scorecard</h2>
            <select className="form-select" aria-label="BinBin series" value={available.indexOf(session)}
                onChange={event => { setSelected(Number(event.target.value)); }}>
                {available.map((item, i) => <option key={i} value={i}>
                    {dateFormat.format(new Date(item.date))} · {item.leagueName}{item.week ? " · Week " + item.week : ""}{item.teamName ? " · " + item.teamName : ""}
                </option>)}
            </select>
        </header>
        <div className="bb-frame-summary">
            <span>BinBin · Scratch scores · Running total below each frame</span>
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
    const {theme, design} = useTheme();
    const palette = chartPalette(theme, design);
    const {player, careerStats: stats, seasonStats, appearances, seasonSlicesFull, appearanceSlicesFull} = data;
    const displayName = player.name ?? player.id;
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
    const latestSession = sessions[0];
    const latestDate = latestSession ? new Date(latestSession.date + "T12:00:00").toLocaleDateString("en-US", {month: "short", day: "numeric", year: "numeric"}) : "";
    const pinfallData = pinfall?.playerId === player.id ? pinfall : null;
    const preferred = preferredPinfallScores(pinfallData?.entries ?? [], player.id, latestSession?.date);
    const blsLatest = preferred?.entry;
    const blsScores = preferred?.scores;
    return (
        <div className="bls-player-profile">
            <div className="bls-player-profile-main">
                <PlayerScorecard
                    name={displayName}
                    source={blsScores ? "BLS pinfall data" : "BinBin Data"}
                    context="Your game, across every recorded league and season."
                    rivalryPath={buildRivalryPath("frame", player.id, undefined, {mode: "career"})}
                    recordsLabel="Career records"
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
                <PlayerFrameHistory key={player.id} sessions={sessions}/>
                <PracticeHistory source="frame" playerId={player.id} playerName={displayName} />
                {pinfallData?.failed ? <p role="status">Pin leaves could not be loaded. Refresh to retry.</p> : <PinfallHistory entries={pinfallData?.entries ?? []} />}
                <div className="bls-profile-hero">
                    <div className="bls-scope-pills mt-3" role="tablist" aria-label="Player views">
                        <button type="button" role="tab" aria-selected={tab === "overview"} className={`bls-scope-pill${tab === "overview" ? " is-active" : ""}`} onClick={() => { setTab("overview"); }}>
                            <span className="bls-scope-pill-label">Overview</span>
                            <span className="bls-scope-pill-sub">Dashboard</span>
                        </button>
                        <button type="button" role="tab" aria-selected={tab === "all"} className={`bls-scope-pill${tab === "all" ? " is-active" : ""}`} onClick={() => { setTab("all"); }}>
                            <span className="bls-scope-pill-label">All stats</span>
                            <span className="bls-scope-pill-sub">Career</span>
                        </button>
                        <button type="button" role="tab" aria-selected={tab === "insights"} className={`bls-scope-pill${tab === "insights" ? " is-active" : ""}`} onClick={() => { setTab("insights"); }}>
                            <span className="bls-scope-pill-label">Insights</span>
                            <span className="bls-scope-pill-sub">What to work on</span>
                        </button>
                    </div>
                </div>
                {tab === "insights" && (
                    <InsightsPanel name={displayName} sessions={data.performanceSessions ?? []} />
                )}
                {tab === "all" && (
                    <AllStatsPanel
                        careerStats={stats}
                        seasonSlicesFull={seasonSlicesFull ?? []}
                        appearanceSlicesFull={appearanceSlicesFull ?? []}
                        appearances={appearances}
                    />
                )}
                {tab === "overview" && <>
                <div className="row g-3 mb-3">
                    <div className="col-md-5">
                        <Card className="bls-profile-card bls-kpi-hero h-100">
                            <div className="bls-profile-card-head">Career highlight</div>
                            <CardBody>
                                <div className="bls-kpi-big">{hasGames ? numberFormat.format(stats.gameStats.average) : "--"}</div>
                                <div className="bls-kpi-big-label">Scratch average</div>
                                <div className="row g-2 mt-3">
                                    <div className="col-6 col-lg-4"><div className="bls-kpi-mini"><div className="bls-kpi-mini-val">{stats.gameStats.count || "--"}</div><div className="bls-kpi-mini-lbl">Games</div></div></div>
                                    <div className="col-6 col-lg-4"><div className="bls-kpi-mini"><div className="bls-kpi-mini-val">{stats.games200 || "--"}</div><div className="bls-kpi-mini-lbl">200+ Games</div></div></div>
                                    <div className="col-6 col-lg-4"><div className="bls-kpi-mini"><div className="bls-kpi-mini-val">{stats.cleanGames || "--"}</div><div className="bls-kpi-mini-lbl">Clean Games</div></div></div>
                                    <div className="col-6 col-lg-4"><div className="bls-kpi-mini"><div className="bls-kpi-mini-val">{stats.hungCount || "--"}</div><div className="bls-kpi-mini-lbl">Got Hung</div></div></div>
                                    <div className="col-6 col-lg-4"><div className="bls-kpi-mini"><div className="bls-kpi-mini-val">{stats.turkeyCount || "--"}</div><div className="bls-kpi-mini-lbl">Turkeys</div></div></div>
                                </div>
                            </CardBody>
                        </Card>
                    </div>
                    <div className="col-md-7">
                        <Card className="bls-profile-card h-100">
                            <div className="bls-profile-card-head">League trend</div>
                            <CardBody>
                                {appearances.some((a) => (a.stats?.gameStats.count ?? 0) > 0)
                                    ? <LeagueTrendChart appearances={appearances} />
                                    : <p className="text-body-secondary mb-0 fs-sm">Not enough league history for a trend chart.</p>}
                            </CardBody>
                        </Card>
                    </div>
                </div>
                <div className="row g-3 mb-3">
                    <div className="col-lg-7">
                        <Card className="bls-profile-card">
                            <div className="bls-profile-card-head">{displayName} - overall career shape</div>
                            <CardBody><CareerRadar stats={stats} /></CardBody>
                        </Card>
                    </div>
                    <div className="col-lg-5">
                        <Card className="bls-profile-card h-100">
                            <div className="bls-profile-card-head">Career snapshot</div>
                            <CardBody>
                                <div className="bls-radial-grid">
                                    <RadialStat label="Strike %" value={pct(stats.strikes)} display={`${pct(stats.strikes)}%`} color={palette.series[0]} />
                                    <RadialStat label="Spare %" value={pct(stats.spares)} display={`${pct(stats.spares)}%`} color={palette.series[1]} />
                                    <RadialStat label="Clean" value={Math.min(100, (stats.cleanGames / Math.max(1, stats.gameStats.count)) * 100)} display={`${stats.cleanGames}`} color={palette.series[2]} />
                                    <RadialStat label="Turkeys" value={Math.min(100, (stats.turkeyCount / Math.max(1, stats.gameStats.count)) * 25)} display={`${stats.turkeyCount}`} color={palette.series[3]} />
                                </div>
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
