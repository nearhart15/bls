import {TeamSwitch,useTeamTab} from "./components/league/team-switch";
import {beerSheetFetcher} from "../data/league/beer-sheet";
import {apiComparisonIssue} from "../data/league/league-comparison";
import {useMyPlayer} from "./components/my-player";
import {ComparisonBar,ComparisonCard,ComparisonTabs,COLOR_A,COLOR_B} from "./components/comparison/comparison-ui";
import {type FC, useCallback, useEffect, useMemo,useState} from "react";
import {Badge, Card, CardBody, Form, Table} from "react-bootstrap";
import {Link, useSearchParams} from "react-router";

import {LEAGUE_DETAILS_CACHE_CATEGORY, LEAGUE_LIST_CACHE_CATEGORY, leagueDetailsFetcher, leagueInfoListFetcher} from "../data/league/league-api";
import type {LeagueDetails} from "../data/league/league-details";
import {AvailableLeagues} from "../data/league/league-info";
import type {TrackedLeagueTeam} from "../data/league/league-team-details";
import {hasLowerHandicap} from "../data/league/handicap";
import ApiTeamCompare from "./components/league/api-team-compare";
import {useDataSource} from "./components/data-source";
import {useCachedFetcher} from "./components/cache/data-loader";
import ErrorDisplay from "./components/error-display";
import Loader from "./components/loader";

const numberFormat = Intl.NumberFormat("en-US", {maximumFractionDigits: 1});
const integerFormat = Intl.NumberFormat("en-US", {maximumFractionDigits: 0});

type TabId = "scoring" | "record" | "roster";

interface Metric {
    key: string;
    label: string;
    get: (team: TrackedLeagueTeam) => number | null;
    integer?: boolean;
    lowerIsBetter?: boolean;
}

const SCORING: Metric[] = [
    {key: "average", label: "Team Average", get: team => team.teamStats?.average ?? null},
    {key: "handicap", label: "Team Handicap", get: team => team.teamStats?.handicap ?? null, integer: true, lowerIsBetter: true},
    {key: "scratchPins", label: "Scratch Pinfall", get: team => team.teamStats?.scratchPins ?? null, integer: true},
    {key: "highGame", label: "High Game", get: team => team.teamStats?.highGame ?? null, integer: true},
    {key: "highSeries", label: "High Series", get: team => team.teamStats?.highSeries ?? null, integer: true},
    {key: "lowGame", label: "Low Game", get: team => team.teamStats?.lowGame ?? null, integer: true},
    {key: "lowSeries", label: "Low Series", get: team => team.teamStats?.lowSeries ?? null, integer: true},
];

const RECORD: Metric[] = [
    {key: "pointsWon", label: "Points Won", get: team => team.pointsWonLost[0]},
    {key: "pointsLost", label: "Points Lost", get: team => team.pointsWonLost[1], lowerIsBetter: true},
    {key: "winPct", label: "Point Win %", get: team => {
        const total = team.pointsWonLost[0] + team.pointsWonLost[1];
        return total > 0 ? team.pointsWonLost[0] / total * 100 : null;
    }},
];

function display(value: number | null, integer = false): string {
    if (value == null) return "—";
    return integer ? integerFormat.format(value) : numberFormat.format(value);
}

const CompareBar: FC<{metric: Metric; teamA: TrackedLeagueTeam; teamB: TrackedLeagueTeam}> = ({metric, teamA, teamB}) => {
    return <ComparisonBar paired={metric.key === "average" || metric.key === "handicap"} label={metric.label} valueA={metric.get(teamA)} valueB={metric.get(teamB)} lowerIsBetter={metric.lowerIsBetter} format={value=>display(value,metric.integer)}/>;
};
const TeamRosterCard: FC<{side: "a" | "b"; team: TrackedLeagueTeam; opponent?: TrackedLeagueTeam}> = ({side, team, opponent}) => {
    const color = side === "a" ? COLOR_A : COLOR_B;
    // Players with no games are rostered but are not eligible for an active matchup row.
    const players = team.roster.filter(player => (player.playerStats?.leagueGames ?? player.playerStats?.gameStats.count ?? 0) > 0);

    return <Card className="bls-profile-card bls-fifa-panel h-100" style={{borderTop: `3px solid ${color}`}}>
        <CardBody className="p-0">
            <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap p-3 border-bottom">
                <div>
                    <div className="fw-semibold" style={{color}}>{team.name}</div>
                    <div className="small text-body-secondary">{players.length} active bowler{players.length === 1 ? "" : "s"} · normal lineup order · lower-handicap edge highlighted</div>
                </div>
                <Badge pill style={{background: color, color: "#fff"}}>Roster</Badge>
            </div>
            {players.length > 0 ? <div className="table-responsive">
                <Table size="sm" className="mb-0 align-middle">
                    <thead><tr><th>Row</th><th>Bowler</th><th className="text-end">Handicap</th><th className="text-end">Games</th></tr></thead>
                    <tbody>{players.map((player, index) => {
                        const games = player.playerStats?.leagueGames ?? player.playerStats?.gameStats.count ?? 0;
                        const opponentPlayers = opponent?.roster.filter(opponentPlayer =>
                            (opponentPlayer.playerStats?.leagueGames ?? opponentPlayer.playerStats?.gameStats.count ?? 0) > 0
                        ) ?? [];
                        const opponentPlayer = opponentPlayers[index];
                        const handicap = player.playerStats?.leagueHandicap ?? null;
                        const opponentHandicap = opponentPlayer?.playerStats?.leagueHandicap ?? null;
                        const isWinner = hasLowerHandicap(handicap, opponentHandicap);
                        return <tr key={player.id ?? player.name} style={isWinner ? {background: `${color}14`} : undefined}>
                            <td className="fw-semibold">{index + 1}</td>
                            <td>
                                {player.id ? <Link to={`/player/${player.id}`} className="bls-link-text text-decoration-none fw-semibold">{player.name}</Link> : player.name}
                                {player.status === "SUBSTITUTE" && <Badge bg="secondary" className="ms-2">Sub</Badge>}
                                {isWinner && <Badge pill className="ms-2" style={{background: color, color: "#fff"}}>Row edge</Badge>}
                            </td>
                            <td className="text-end">{handicap == null ? "—" : integerFormat.format(handicap)}</td>
                            <td className="text-end">{games}</td>
                        </tr>;
                    })}</tbody>
                </Table>
            </div> : <div className="p-3 text-body-secondary">No roster data is available for this team.</div>}
        </CardBody>
    </Card>;
};

const TeamCard: FC<{side: "a" | "b"; team: TrackedLeagueTeam; teams: TrackedLeagueTeam[]; otherId: string; onChange: (id: string) => void}> = ({side, team, teams, otherId, onChange}) => {
    const color = side === "a" ? COLOR_A : COLOR_B;
    const [query,setQuery]=useState("");
    return <ComparisonCard side={side} badge={<>#{team.number}</>} name={<>{team.name}</>} metadata={<><span>{team.currentRank || "Team"}</span><span>{display(team.teamStats?.average ?? null)} avg</span></>}>
        <input className="form-control form-control-sm" aria-label={"Find team "+side} placeholder="Team # or name" type="search" value={query} onChange={e=>{setQuery(e.target.value);}}/>
        <Form.Select aria-label={"Team "+side} size="sm" className="bls-fifa-change" value={team.id} onChange={event => { onChange(event.target.value);setQuery(""); }} style={{borderColor: color}}>
                {teams.filter(c=>c.id===team.id||("#"+c.number+" "+c.name).toLowerCase().includes(query.trim().toLowerCase())).map(candidate => <option key={candidate.id} value={candidate.id} disabled={candidate.id === otherId}>#{candidate.number} {candidate.name} · BinBin</option>)}
            </Form.Select>
    </ComparisonCard>;
};

const BinBinTeamCompare: FC = () => {
    const [params, setParams] = useSearchParams();
    const {data: leagueList, isLoading: listLoading, error: listError} = useCachedFetcher<AvailableLeagues>(leagueInfoListFetcher, LEAGUE_LIST_CACHE_CATEGORY);
    const {data: sheet} = useCachedFetcher(beerSheetFetcher, "beer-league-import-v1");
    const availableLeagues = useMemo(() => leagueList?.seasons.flatMap(season => season.leagues.filter(league => league.hasData() && league.teams.length > 1)) ?? [], [leagueList]);
    const preferred = useMyPlayer("frame");
    const requestedLeague = params.get("league") ?? "";
    const leagueInfo = requestedLeague ? availableLeagues.find(league => league.id === requestedLeague) : availableLeagues.find(league => league.id === preferred?.leagueId) ?? availableLeagues[0];
    const fetcher = useCallback((dataLoc: string) => leagueDetailsFetcher(dataLoc, leagueInfo?.id), [leagueInfo?.id]);
    const {data: leagueDetails, isLoading: detailsLoading, error: detailsError} = useCachedFetcher<LeagueDetails>(fetcher.bind(null, leagueInfo?.dataLoc ?? ""), LEAGUE_DETAILS_CACHE_CATEGORY, leagueInfo?.id, Boolean(leagueInfo?.dataLoc));
    const [tab, setTab] = useTeamTab();

    useEffect(() => {
        if (leagueInfo && !requestedLeague) {
            const next = new URLSearchParams(params);
            next.set("league", leagueInfo.id ?? "");
            setParams(next, {replace: true});
        }
    }, [leagueInfo, requestedLeague, params, setParams]);

    const teams = leagueDetails?.teams.filter(team => team.teamStats != null) ?? [];
    const requestedA = params.get("a") ?? "";
    const requestedB = params.get("b") ?? "";
    const teamA = requestedA ? teams.find(team => team.id === requestedA) : teams.find(team =>
        preferred && preferred.leagueId === leagueInfo?.id && team.id === preferred.teamId && team.id !== requestedB) ?? teams.find(team => team.id !== requestedB);
    const teamB = requestedB ? teams.find(team => team.id === requestedB && team.id !== teamA?.id) : teams.find(team => team.id !== teamA?.id);
    const activeMetrics = tab === "scoring" ? SCORING : RECORD;

    const updateSelection = (changes: {league?: string; a?: string; b?: string}) => {
        const next = new URLSearchParams(params);
        for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value);
            else next.delete(key);
        }
        setParams(next);
    };

    const official = (team?: TrackedLeagueTeam) => sheet?.standings.find(s => s.number === team?.number);
    const a = official(teamA), b = official(teamB);
    const published = a && b && sheet && leagueDetails && !apiComparisonIssue(sheet,leagueDetails,a,b);
    if (listLoading) return <Loader/>;
    if (listError) return <ErrorDisplay message="Error loading leagues for team comparison." error={listError}/>;
    if (requestedLeague && !leagueInfo) return <ErrorDisplay message="The league in this comparison link is unavailable. Choose a league from Team League Data."/>;
    if (!leagueInfo?.dataLoc) return <p role="status">No published scores are available for team comparison.</p>;
    if (detailsLoading) return <Loader/>;
    if (detailsError) return <ErrorDisplay message="Error loading team comparison data." error={detailsError}/>;

    return <div className="container-md bls-compare bls-fifa-compare">
        <div className="bls-compare-hero mb-3">
            <span className="bls-hero-kicker">BinBin Data · Head to head</span>
            <h1>Team Compare</h1>
            <div className="text-body-secondary">Compare team-level scoring and league performance.</div>
        </div>
        <Card className="bls-profile-card mb-3 bls-fifa-panel"><CardBody>
            <Form.Label>League</Form.Label>
            <Form.Select value={leagueInfo?.id ?? ""} onChange={event => { updateSelection({league: event.target.value, a: "", b: ""}); }}>
                {availableLeagues.map(league => <option key={league.id} value={league.id}>{league.name} · {leagueList?.seasons.find(s => s.leagues.includes(league))?.season}</option>)}
            </Form.Select>
        </CardBody></Card>
        {teamA && teamB ? <>
            <TeamSwitch league={leagueDetails??undefined} sheet={sheet??undefined} a={a} b={b} tab={tab}/>
            {published && <Card className="mb-3 bls-profile-card"><CardBody>
                <strong>Official A.B.C. standings · {sheet.league?.date}</strong>
                {[teamA,teamB].map(team => {
                    const row = official(team)!;
                    const [won,lost] = team.pointsWonLost;
                    const pins = team.teamStats?.scratchPins;
                    return <div key={team.id} className="mt-2">
                        <Link to={"/league/"+leagueInfo?.id+"/"+team.id+"?focus=record"}>{row.name} · Record details</Link> · Official sheet · #{row.place} · {row.won}–{row.lost} · {row.scratchPins.toLocaleString()} scratch pins
                        {(won !== row.won || lost !== row.lost || pins !== row.scratchPins) &&
                            <div className="small text-warning-emphasis">Calculated from BinBin · {won}–{lost} · {pins?.toLocaleString()} pins. Team credits and points can differ between sources.</div>}
                    </div>;
                })}
            </CardBody></Card>}
            <p className="small text-body-secondary">Comparisons below are calculated from BinBin, including team credits for absences.</p>
            <div className="bls-fifa-heads mb-3">
                <TeamCard side="a" team={teamA} teams={teams} otherId={teamB.id ?? ""} onChange={id => { updateSelection({a: id}); }}/>
                <div className="bls-fifa-vs"><span>VS</span><Badge pill style={{background: "#6e6e73", color: "#fff"}}>TEAM</Badge></div>
                <TeamCard side="b" team={teamB} teams={teams} otherId={teamA.id ?? ""} onChange={id => { updateSelection({b: id}); }}/>
            </div>
            <ComparisonTabs<TabId> active={tab} onChange={setTab} tabs={[["scoring","Scoring"],["record","League Record"],["roster","Rosters"]]}/>
            {tab === "roster" ? <div className="row g-3">
                <div className="col-12 col-lg-6"><TeamRosterCard side="a" team={teamA} opponent={teamB}/></div>
                <div className="col-12 col-lg-6"><TeamRosterCard side="b" team={teamB} opponent={teamA}/></div>
            </div> : <Card className="bls-profile-card bls-fifa-panel"><CardBody><div className="bls-fifa-col">
                <div className="bls-fifa-col-title">{tab === "scoring" ? "Team scoring" : "League record · Calculated from BinBin"}</div>
                {activeMetrics.map(metric => <CompareBar key={metric.key} metric={metric} teamA={teamA} teamB={teamB}/>) }
            </div></CardBody></Card>}
        </> : <Card className="bls-profile-card"><CardBody><p>The selected teams are unavailable for this league.</p><button type="button" className="btn btn-outline-primary btn-sm" onClick={() => { updateSelection({a: "", b: ""}); }}>Choose available teams</button></CardBody></Card>}
    </div>;
};

const TeamCompare: FC = () => {
    const [params] = useSearchParams();
    const {source, setSource} = useDataSource();
    const requestedSource = params.get("source");
    const linkedSource = requestedSource === "api" || requestedSource === "frame" ? requestedSource : null;

    useEffect(() => {
        if (linkedSource && linkedSource !== source) setSource(linkedSource);
    }, [linkedSource, source, setSource]);

    if (linkedSource && linkedSource !== source) return <Loader/>;
    return source === "api" ? <ApiTeamCompare/> : <BinBinTeamCompare/>;
};

export default TeamCompare;
