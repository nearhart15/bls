import {FrameNights} from "./comparison-nights";
import {useSearchParams} from "react-router";
import RivalryStudio, {useRivalryMatchup} from "../comparison/rivalry-studio";
import {buildRivalryPath} from "../comparison/rivalry-data";
import {bowlerTeamNames} from "../home/bowler-launchpad-data";
import {ComparisonBar,ComparisonCard,ComparisonTabs,COLOR_A,COLOR_B} from "../comparison/comparison-ui";
import {radarOptions} from "../charts/radar-options";
import {aggregateSlices as bagFromSlices} from "../../../data/player/slice-stats";
import {statsValues} from "../../../data/player/stat-projection";
/*
 * Player Compare — FIFA-style dashboard © 2026
 */

import {type FC, type ReactNode, useCallback, useMemo, useState} from "react";
import Chart from "../charts/safe-chart";
import type {ApexOptions} from "apexcharts";
import {Badge, Card, CardBody, Col, Form, Row} from "react-bootstrap";

import {
    aggregatePlayerData,
    buildFullPlayerList,
    PLAYER_DETAIL_CACHE_CATEGORY,
    PLAYER_INDEX_CACHE_CATEGORY,
    type AggregatedPlayerData,
    type PlayerAppearanceSlice,
    type PlayerListEntry,
    type PlayerListSeasonSlice,
} from "../../../data/player/player-aggregate";
import type {PlayerStats} from "../../../data/player/player-stats";
import {useCachedFetcher} from "../cache/data-loader";
import Loader from "../loader";
import ErrorDisplay from "../error-display";
import {useTheme} from "../theme";
import {chartPalette} from "../charts/chart-theme";

const numberFormat = Intl.NumberFormat("en-US", {style: "decimal", maximumFractionDigits: 1});
const intFormat = Intl.NumberFormat("en-US", {style: "decimal", maximumFractionDigits: 0});


type Mode = "career" | "season";
type TabId = "scoring" | "conversion" | "volume";

interface StatDef {
    key: string;
    label: string;
    format: (v: number | null | undefined) => string;
}

const fmtN = (v: number | null | undefined) => (v != null ? numberFormat.format(v) : "—");
const fmtI = (v: number | null | undefined) => (v != null ? intFormat.format(v) : "—");
const fmtP = (v: number | null | undefined) => (v != null ? `${numberFormat.format(v)}%` : "—");
const fmtR = (v: number | null | undefined) => (v != null ? `${v.toFixed(2)} : 1` : "—");

const SCORING: StatDef[] = [
    {key: "average", label: "Average", format: fmtN},
    {key: "highGame", label: "High game", format: fmtI},
    {key: "highSeries", label: "High series", format: fmtI},
    {key: "lowGame", label: "Low game", format: fmtI},
    {key: "lowSeries", label: "Low series", format: fmtI},
    {key: "firstBall", label: "First ball avg", format: fmtN},
];

const CONVERSION: StatDef[] = [
    {key: "strikePct", label: "Strike %", format: fmtP},
    {key: "sparePct", label: "Spare %", format: fmtP},
    {key: "singlePinPct", label: "Single-pin spare %", format: fmtP},
    {key: "openPct", label: "Open %", format: fmtP},
    {key: "splitPct", label: "Split conversion %", format: fmtP},
    {key: "strikeToSparePct", label: "Strike : spare", format: fmtR},
    {key: "singlePinPickup", label: "Projected avg with all single pins", format: fmtN},
    {key: "cleanGames", label: "Clean games", format: fmtI},
    {key: "hungCount", label: "Got hung", format: fmtI},
    {key: "turkeyCount", label: "Turkeys", format: fmtI},
];

const VOLUME: StatDef[] = [
    {key: "games", label: "Games", format: fmtI},
    {key: "seriesCount", label: "Series", format: fmtI},
    {key: "pinfall", label: "Pinfall", format: fmtI},
    {key: "games200", label: "200+ games", format: fmtI},
    {key: "games300", label: "300 games", format: fmtI},
    {key: "series600", label: "600+ series", format: fmtI},
    {key: "series800", label: "800+ series", format: fmtI},
];

const ALL_STATS = [...SCORING, ...CONVERSION, ...VOLUME];

function num(v: number | null | undefined): number {
    return v == null || Number.isNaN(v) ? 0 : v;
}

type StatBag = Record<string, number | null>;

function bagFromListEntry(entry: PlayerListEntry): StatBag {
    return bagFromSlices(entry.seasonSlices ?? [{
        average: entry.average, games: entry.games, pinfall: entry.pinfall,
        highGame: entry.highGame, highSeries: entry.highSeries, games200: entry.games200,
    }]);
}

function bagFromCareer(stats: PlayerStats): StatBag {
    const values = statsValues(stats);
    return {...values, highGame: values.highGame || null, highSeries: values.highSeries || null, seriesCount: values.seriesCount || null};
}

function scopeListEntry(entry: PlayerListEntry, mode: Mode, season: string, leagueId: string): StatBag {
    if (mode === "career") return bagFromListEntry(entry);
    const apps = entry.appearanceSlices ?? [];
    if (leagueId && season) {
        return bagFromSlices(apps.filter((a: PlayerAppearanceSlice) => a.leagueId === leagueId && a.season === season));
    }
    if (season) {
        const seasonSlices = (entry.seasonSlices ?? []).filter((s: PlayerListSeasonSlice) => s.season === season);
        if (seasonSlices.length > 0) return bagFromSlices(seasonSlices);
        return bagFromSlices(apps.filter((a) => a.season === season));
    }
    return bagFromListEntry(entry);
}

const FifaBar: FC<{
    label: string;
    valueA: number | null;
    valueB: number | null;
    lowerIsBetter?: boolean;
    format: (v: number | null | undefined) => string;
}> = ({label, valueA, valueB, format, lowerIsBetter = false}) => {
    return <ComparisonBar label={label} valueA={valueA} valueB={valueB} format={format} lowerIsBetter={lowerIsBetter}/>;
};
const DualRadar: FC<{bagA: StatBag; bagB: StatBag; nameA: string; nameB: string}> = ({bagA, bagB, nameA, nameB}) => {
    const {theme, design} = useTheme();
    const palette = chartPalette(theme, design);
    const clampPct = (v: number | null | undefined) => Math.max(0, Math.min(100, num(v)));
    const firstBallPct = (v: number | null | undefined) => clampPct(num(v) * 10);
    const cats = ["Strike %", "Spare %", "Single-pin %", "1st ball %"];
    const seriesA = [
        clampPct(bagA.strikePct),
        clampPct(bagA.sparePct),
        clampPct(bagA.singlePinPct),
        firstBallPct(bagA.firstBall),
    ];
    const seriesB = [
        clampPct(bagB.strikePct),
        clampPct(bagB.sparePct),
        clampPct(bagB.singlePinPct),
        firstBallPct(bagB.firstBall),
    ];
    const base = radarOptions(theme, false, cats, [], 0.2, design);
    const options: ApexOptions = {
        ...base,
        chart: {type: "radar", background: "transparent", toolbar: {show: false}, fontFamily: "Inter, sans-serif"},
        theme: {mode: theme},
        // Match the two player labels in the comparison cards.
        colors: design === "classic" ? [COLOR_A, COLOR_B] : palette.isDark ? ["#ff6488", "#00d4ff"] : ["#c91843", "#00788c"],
        fill: {opacity: 0.18},
        stroke: {width: 2},
        markers: {size: 3, strokeWidth: 0},
        xaxis: {categories: cats, labels: {style: {colors: Array(cats.length).fill(palette.text), fontSize: "11px", fontWeight: 600}}},
        yaxis: {show: false, min: 0, max: 100, tickAmount: 4},
        legend: {position: "bottom", labels: {colors: palette.text}},
        tooltip: {theme, y: {formatter: (val: number) => `${Number(val).toFixed(1)}%`}},
        plotOptions: base.plotOptions,
    };
    return (
        <Chart key={`${nameA}-${nameB}-${seriesA.join(",")}-${seriesB.join(",")}`} options={options} series={[{name: nameA, data: seriesA}, {name: nameB, data: seriesB}]} type="radar" height={340} width="100%" />
    );
};

const PlayerCareerFetch: FC<{playerId: string; children: (d: AggregatedPlayerData | null, loading: boolean) => ReactNode}> = ({playerId, children}) => {
    const fetcher = useCallback(() => aggregatePlayerData(playerId), [playerId]);
    const {data, isLoading} = useCachedFetcher<AggregatedPlayerData>(fetcher, PLAYER_DETAIL_CACHE_CATEGORY, playerId);
    return <>{children(data ?? null, isLoading)}</>;
};

const CareerPair: FC<{idA: string; idB: string; children: (a: StatBag | null, b: StatBag | null, loading: boolean) => ReactNode}> = ({idA, idB, children}) => (
    <PlayerCareerFetch playerId={idA}>
        {(dataA, loadA) => (
            <PlayerCareerFetch playerId={idB}>
                {(dataB, loadB) => children(dataA ? bagFromCareer(dataA.careerStats) : null, dataB ? bagFromCareer(dataB.careerStats) : null, loadA || loadB)}
            </PlayerCareerFetch>
        )}
    </PlayerCareerFetch>
);

const PlayerCard: FC<{side: "a" | "b"; name: string; bag: StatBag}> = ({side, name, bag}) => (
    <ComparisonCard side={side} badge={<>{bag.average != null ? numberFormat.format(bag.average) : "—"}</>} name={name}
        metadata={<><span>{bag.games != null ? intFormat.format(bag.games) + " games" : "—"}</span><span>{bag.highGame != null ? "HG " + intFormat.format(bag.highGame) : ""}</span></>}>{null}</ComparisonCard>
);

const StatColumn: FC<{title: string; stats: StatDef[]; bagA: StatBag; bagB: StatBag}> = ({title, stats, bagA, bagB}) => (
    <div className="bls-fifa-col">
        <div className="bls-fifa-col-title">{title}</div>
        {stats.map((s) => (
            <FifaBar key={s.key} label={s.label} lowerIsBetter={["openPct","hungCount"].includes(s.key)} valueA={bagA[s.key] ?? null} valueB={bagB[s.key] ?? null} format={s.format} />
        ))}
    </div>
);

const PlayerCompare: FC = () => {
    const listFetcher = useCallback(() => buildFullPlayerList(), []);
    const {data, isLoading, error} = useCachedFetcher<PlayerListEntry[]>(listFetcher, PLAYER_INDEX_CACHE_CATEGORY);
    const [params, setParams] = useSearchParams();
    const mode: Mode = params.get("mode") === "career" ? "career" : "season";
    const [tab, setTab] = useState<TabId>("scoring");

    const seasons = useMemo(() => {
        if (!data) return [] as string[];
        const set = new Set<string>();
        for (const p of data) {
            for (const s of p.seasonSlices ?? []) set.add(s.season);
            for (const a of p.appearanceSlices ?? []) if (a.season) set.add(a.season);
        }
        return [...set].sort((a, b) => b.localeCompare(a, undefined, {numeric: true}));
    }, [data]);

    const requestedSeason = params.get("season") ?? "";
    const season = seasons.includes(requestedSeason) ? requestedSeason : seasons[0] ?? "";

    const leagues = useMemo(() => {
        if (!data || !season) return [] as {id: string; name: string}[];
        const map = new Map<string, string>();
        for (const p of data) {
            for (const a of p.appearanceSlices ?? []) {
                if (!a.leagueId || a.season !== season) continue;
                if (!map.has(a.leagueId)) map.set(a.leagueId, a.leagueName || a.leagueId);
            }
        }
        return [...map.entries()].map(([id, name]) => ({id, name})).sort((x, y) => x.name.localeCompare(y.name));
    }, [data, season]);

    const requestedLeague = params.get("leagueId") ?? "";
    const leagueId = leagues.some(league => league.id === requestedLeague) ? requestedLeague : "";

    const eligible = useMemo(() => {
        if (!data) return [] as PlayerListEntry[];
        return data.filter((p) => num(scopeListEntry(p, mode, season, leagueId).games) > 0).sort((x, y) => x.name.localeCompare(y.name));
    }, [data, mode, season, leagueId]);

    const rows = useMemo(() => eligible.map(player => {
        const stats = scopeListEntry(player, mode, season, leagueId);
        return {id: player.id, name: player.name, average: stats.average, games: stats.games ?? 0,
            teamName: bowlerTeamNames(player, mode === "season" ? season : undefined).join(" · ")};
    }), [eligible, mode, season, leagueId]);
    const matchup = useRivalryMatchup(rows, "frame", {mode, season, leagueId});
    const idA = matchup.a?.id ?? "", idB = matchup.b?.id ?? "";
    function changeScope(nextMode: Mode, nextSeason: string, nextLeague: string) {
        const path = buildRivalryPath("frame", idA, idB, {mode: nextMode, season: nextSeason, leagueId: nextLeague});
        setParams(new URLSearchParams(path.split("?")[1]), {replace: true});
    }
    const aEntry = eligible.find((p) => p.id === idA);
    const bEntry = eligible.find((p) => p.id === idB);
    const listBagA = aEntry ? scopeListEntry(aEntry, mode, season, leagueId) : null;
    const listBagB = bEntry ? scopeListEntry(bEntry, mode, season, leagueId) : null;

    const renderBoard = ({bagA, bagB, nameA, nameB}: {bagA: StatBag; bagB: StatBag; nameA: string; nameB: string}) => {
        let scoreA = 0, scoreB = 0;
        for (const s of ALL_STATS) {
            const av = bagA[s.key], bv = bagB[s.key];
            if (av == null || bv == null || av === bv) continue;
            const aWins = ["openPct", "hungCount"].includes(s.key) ? av < bv : av > bv;
            if (aWins) scoreA++; else scoreB++;
        }
        return (
            <>
                <div className="bls-fifa-heads mb-3">
                    <PlayerCard side="a" name={nameA} bag={bagA}/>
                    <div className="bls-fifa-vs"><span>VS</span><Badge pill style={{background: scoreA >= scoreB ? COLOR_A : COLOR_B, color: "#fff"}}>{scoreA}–{scoreB}</Badge></div>
                    <PlayerCard side="b" name={nameB} bag={bagB}/>
                </div>
                <ComparisonTabs<TabId> active={tab} onChange={setTab} tabs={[["scoring","Scoring"],["conversion","Conversion"],["volume","Volume"]]}/>
                <Row className="g-3">
                    <Col lg={8}>
                        <Card className="bls-profile-card bls-fifa-panel">
                            <CardBody>
                                {tab === "scoring" && <StatColumn title="Match scoring" stats={SCORING} bagA={bagA} bagB={bagB} />}
                                {tab === "conversion" && <StatColumn title="Conversion & spare game" stats={CONVERSION} bagA={bagA} bagB={bagB} />}
                                {tab === "volume" && <StatColumn title="Workload & honor scores" stats={VOLUME} bagA={bagA} bagB={bagB} />}
                            </CardBody>
                        </Card>
                    </Col>
                    <Col lg={4}>
                        <Card className="bls-profile-card bls-fifa-panel h-100">
                            <div className="bls-profile-card-head">Attributes map</div>
                            <CardBody><DualRadar bagA={bagA} bagB={bagB} nameA={nameA} nameB={nameB} /></CardBody>
                        </Card>
                    </Col>
                </Row>
            </>
        );
    };

    return (
        <div className="bls-compare bls-fifa-compare">
            {data && !isLoading && !error && <RivalryStudio source="frame" rows={rows} matchup={matchup} scopeLabel={mode === "career" ? "All recorded seasons" : season + " · " + (leagues.find(league => league.id === leagueId)?.name ?? "All leagues")}/> }
            {aEntry&&bEntry&&<FrameNights a={aEntry} b={bEntry} season={mode==="career"?"":season} league={mode==="career"?"":leagueId}/>}
            {isLoading && <Loader />}
            {error != null && <ErrorDisplay message="Error loading players." error={error} />}
            {data && !isLoading && !error && (
                <>
                    <Card className="bls-profile-card mb-3 bls-fifa-panel">
                        <CardBody>
                            <Row className="g-3">
                                <Col xs={12}>
                                    <div className="bls-scope-pills">
                                        <button type="button" className={`bls-scope-pill${mode === "career" ? " is-active" : ""}`} onClick={() => { changeScope("career", "", ""); }}>
                                            <span className="bls-scope-pill-label">Careers</span>
                                            <span className="bls-scope-pill-sub">All seasons</span>
                                        </button>
                                        <button type="button" className={`bls-scope-pill${mode === "season" ? " is-active" : ""}`} onClick={() => { changeScope("season", seasons[0] ?? "", ""); }}>
                                            <span className="bls-scope-pill-label">Season / league</span>
                                            <span className="bls-scope-pill-sub">Year first</span>
                                        </button>
                                    </div>
                                </Col>
                                {mode === "season" && (
                                    <>
                                        <Col md={6}>
                                            <Form.Label htmlFor="rivalry-season" className="bls-meta-label">Season / year</Form.Label>
                                            <Form.Select id="rivalry-season" value={season} onChange={(e) => { changeScope("season", e.target.value, ""); }}>
                                                {seasons.length === 0 && <option value="">No seasons available</option>}
                                                {seasons.map((s) => <option key={s} value={s}>{s}</option>)}
                                            </Form.Select>
                                        </Col>
                                        <Col md={6}>
                                            <Form.Label htmlFor="rivalry-league" className="bls-meta-label">League</Form.Label>
                                            <Form.Select id="rivalry-league" value={leagueId} onChange={(e) => { changeScope(mode, season, e.target.value); }} disabled={!season}>
                                                <option value="">{season ? "All leagues this season" : "Select a season first"}</option>
                                                {leagues.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                                            </Form.Select>
                                        </Col>
                                    </>
                                )}
                            </Row>
                        </CardBody>
                    </Card>
                    {mode === "season" && !season && (
                        <Card className="bls-profile-card"><CardBody className="text-center text-body-secondary py-5">Choose a season before picking a league or bowlers.</CardBody></Card>
                    )}
                    {aEntry && bEntry && mode === "career" && (
                        <CareerPair key={`${aEntry.id}-${bEntry.id}`} idA={aEntry.id} idB={bEntry.id}>
                            {(bagA, bagB, loading) => loading ? <Loader /> : bagA && bagB
                                ? renderBoard({bagA: bagA, bagB: bagB, nameA: aEntry.name, nameB: bEntry.name})
                                : listBagA && listBagB
                                    ? renderBoard({bagA: listBagA, bagB: listBagB, nameA: aEntry.name, nameB: bEntry.name})
                                    : null}
                        </CareerPair>
                    )}
                    {aEntry && bEntry && mode === "season" && season && listBagA && listBagB && (
                        renderBoard({bagA: listBagA, bagB: listBagB, nameA: aEntry.name, nameB: bEntry.name})
                    )}
                </>
            )}
        </div>
    );
};

export default PlayerCompare;
