import {TeamLogo} from "../team-logo";
import {type FC, useId, useLayoutEffect, useRef, useState} from "react";
import moment from "moment";
import {Badge, Card, CardBody, CardHeader, Stack, Table} from "react-bootstrap";
import {ArrowLeftRight, ArrowsCollapse, ArrowsExpand, BoxArrowDown, BoxArrowUp, PersonX} from "react-bootstrap-icons";
import {Link} from "react-router";

import {isNonEmptyString} from "../../../data/utils/utils";
import type {LeagueDetails} from "../../../data/league/league-details";
import {TrackedLeagueTeam} from "../../../data/league/league-team-details";
import {opponentDisplay} from "../../../data/league/opponent-display";
import PamAttendance from "./pam-attendance";
import {matchupComparisonUrl, normalizedTeamName} from "../../../data/league/league-comparison";
import {type Breakpoint, BS_BP_XS, isBreakpointSmallerThan} from "../ui-utils";
import Loader from "../loader";
import {type GameScore, type LeagueMatchup, type MatchupType, SeriesScore, TeamScore} from "../../../data/league/league-matchup";
import "../../../sass/matchup-scoreboard.scss";
import MatchupDetailsDisplay from "./league-team-matchup-details";

const MatchupTypeConversion = new Map<MatchupType, string>([
    ["REGULAR-DIVISION", "Division"], ["REGULAR-INTER-DIVISION", "Inter Division"], ["POSITION", "Position"],
    ["POSITION-INTER-DIVISION", "Position"], ["POSITION-INTRA-DIVISION", "Position"], ["FUN", "Non League"], ["OTHERS", "Non League"]
]);

interface TeamNameInfoProps { teamNumber?: number; name?: string; enteringPosition?: string; }
const TeamNameInfo: FC<TeamNameInfoProps> = ({teamNumber, name, enteringPosition}) => <>
    <span><TeamLogo name={name} compact/>{teamNumber != null && teamNumber > 0 && <>#{teamNumber} </>}{name}&nbsp;{isNonEmptyString(enteringPosition) && <small> [ {enteringPosition} ]</small>}</span>
</>;

interface GameSummaryAndPointsProps { teamNumber?: number; teamScore?: TeamScore; isBlindOrAbsent?: boolean; matchupGames?: number; currentBreakpoint?: Breakpoint; }
const GameSummaryAndPoints: FC<GameSummaryAndPointsProps> = ({teamNumber, teamScore, isBlindOrAbsent, matchupGames = 3, currentBreakpoint}) => {
    const showBlindAbsent = isBlindOrAbsent ?? false;
    const keyPrefix = useId();
    const gameLoopArray = new Array<number>(matchupGames).fill(0);
    return <Table bordered size="sm" className={`bls-matchup-score-table p-0 lh-1 my-1 text-end ${isBreakpointSmallerThan(currentBreakpoint, BS_BP_XS) ? "fs-xs" : ""}`}><tbody>
        <tr>
            {teamNumber != null && teamNumber > 0 && <td rowSpan={2} className="align-middle text-center fw-semibold">#{teamNumber}{showBlindAbsent && <PersonX/>}</td>}
            {!showBlindAbsent ? <>{teamScore?.games.map((g, i) => <td className="p-1" key={`scratch-${keyPrefix}-${i}`}>{g.effectiveScratchScore}</td>)}<td className="p-1">{teamScore?.series.effectiveScratchScore}</td></> : <>{gameLoopArray.map((_g, i) => <td className="p-1 text-decoration-line-through" key={`scratch-${keyPrefix}-${i}`}>0</td>)}<td className="p-1 text-decoration-line-through">0</td></>}
        </tr>
        <tr>
            {!showBlindAbsent ? <>{teamScore?.games.map((g, i) => <td className={`p-1 ${g.pointsWon > 0 ? "bg-success-subtle" : ""}`} key={`hdcp-${keyPrefix}-${i}`}>{g.hdcpScore}</td>)}<td className={`p-1 ${(teamScore?.series.pointsWon ?? 0) > 0 ? "bg-success-subtle" : ""}`}>{teamScore?.series.hdcpScore}</td></> : <>{gameLoopArray.map((_g, i) => <td className="p-1 text-decoration-line-through" key={`hdcp-${keyPrefix}-${i}`}>0</td>)}<td className="p-1 text-decoration-line-through">0</td></>}
        </tr>
    </tbody></Table>;
};

const calculateTeamHdcp = (gameScores?: GameScore[], seriesScore?: SeriesScore, preCalcHdcp?: number) => {
    if (gameScores?.length) {
        const handicaps = gameScores.map(game => game.hdcp);
        const average = handicaps.reduce((sum, value) => sum + value, 0) / handicaps.length;
        return handicaps.every(value => value === handicaps[0])
            ? String(handicaps[0])
            : String(Math.round(average));
    }
    if (seriesScore?.hdcp && seriesScore.games) return Math.round(seriesScore.hdcp / seriesScore.games).toString();
    return preCalcHdcp && preCalcHdcp > 0 ? Math.round(preCalcHdcp).toString() : "UNKNOWN";
};
const twoDigitNumberFormat = Intl.NumberFormat("en-US", {style: "decimal", minimumIntegerDigits: 2});

interface MatchupDisplayProps {
    leagueDetails: LeagueDetails | null;
    matchup: LeagueMatchup;
    teamDetails: TrackedLeagueTeam;
    currentBreakpoint?: Breakpoint;
    showPam: boolean;
    detailsExpanded: boolean;
    onToggleDetails: () => void;
}
const MatchupDisplay: FC<MatchupDisplayProps> = ({leagueDetails, matchup, teamDetails, currentBreakpoint, showPam, detailsExpanded, onToggleDetails}) => {
    const detailsId = useId();
    const showMatchupDetails = Boolean(matchup.bowlDate && !matchup.bowlDate.isAfter(moment()) && matchup.scores?.games.length);
    const isOpponentVacantOrAbsent = Boolean(matchup.opponent?.absent || matchup.opponent?.vacant);
    const opponent = opponentDisplay(leagueDetails, matchup.opponent);
    const weekPrefix = leagueDetails?.bowlingDays?.durationUnit ?? "WK";
    const gamesPerMatchup = leagueDetails?.bowlingDays?.gamesPerWeek ?? 3;
    const compareUrl = matchupComparisonUrl(leagueDetails, teamDetails, matchup);

    return <Card className="bls-matchup-card mx-auto px-0 py-0 w-100">
        <CardHeader className="bls-matchup-week-header fw-semibold px-2 py-1"><Stack direction="horizontal" gap={3}>
            <div>{weekPrefix} {twoDigitNumberFormat.format(matchup.week)}</div><div>{matchup.scheduledDate?.format("DD MMM")}</div>
            <div className="me-auto">{matchup.bowlDate && !matchup.bowlDate.isSame(matchup.scheduledDate, "day") && <>&nbsp;<small><Badge bg="light">{matchup.bowlDate.isBefore(matchup.scheduledDate, "day") ? "Pre-Bowl" : "Post-Bowl"}</Badge></small></>}</div>
            <div>Lanes {matchup.lanes.filter(n=>n>0).map(n=>twoDigitNumberFormat.format(n)).join(" - ")||"To be assigned"}</div>
            {showPam && leagueDetails?.id && <PamAttendance leagueId={leagueDetails.id} week={matchup.week}/>}
        </Stack></CardHeader>
        <CardBody className="py-0 px-1 mb-auto">
            {matchup.resultsUnavailable && <p className="alert alert-warning py-2 my-2 small">Results unavailable. The source scorecard has an invalid or incomplete frame.</p>}
            <Stack direction="horizontal" gap={2}>
            <div className="bls-matchup-team bls-matchup-team-home"><Stack direction="vertical" className="mx-auto"><div className="align-middle"><TeamNameInfo teamNumber={teamDetails.number} name={teamDetails.name} enteringPosition={matchup.enteringRank}/><br/><span className="fs-sm">hdcp: {calculateTeamHdcp(matchup.scores?.games, matchup.scores?.series, teamDetails.teamStats?.handicap)}</span></div><div className="d-none d-sm-block">{showMatchupDetails && <GameSummaryAndPoints teamScore={matchup.scores} currentBreakpoint={currentBreakpoint}/>}</div></Stack></div>
            <div className="bls-matchup-center"><Stack direction="vertical" className="text-center h-100">
                <div><small className={matchup.matchup.startsWith("POSITION") ? "text-danger" : ""}>{MatchupTypeConversion.get(matchup.matchup)}</small></div>
                <div className="my-auto align-middle">{showMatchupDetails && <span className="bls-scoreboard-points">{matchup.pointsWonLost[0]}–{matchup.pointsWonLost[1]}<small>Points</small></span>}</div>
                {compareUrl && <div className="d-none d-sm-block my-1"><Link className="bls-matchup-desktop-action" to={compareUrl}>Team Compare</Link></div>}
                <div className="d-none d-sm-block w-auto">{showMatchupDetails && <button type="button" className="bls-details-toggle bls-matchup-desktop-action" aria-expanded={detailsExpanded} aria-controls={detailsId} onClick={onToggleDetails}>{detailsExpanded ? <><ArrowsCollapse/><span>Hide Game Details</span></> : <><ArrowsExpand/><span>Game Details</span></>}</button>}</div>
            </Stack></div>
            <div className="bls-matchup-team bls-matchup-team-away"><Stack direction="vertical" className="mx-auto"><div className="text-end align-middle"><TeamNameInfo teamNumber={opponent.number} name={opponent.name} enteringPosition={opponent.enteringRank}/><br/>{isOpponentVacantOrAbsent && <><PersonX/>&nbsp;</>}<span className="fs-sm">hdcp: <span className={isOpponentVacantOrAbsent ? "text-decoration-line-through" : ""}>{calculateTeamHdcp(matchup.opponent?.scores?.games, matchup.opponent?.scores?.series, matchup.opponent?.teamHdcp)}</span></span></div><div className="d-none d-sm-block">{showMatchupDetails && <GameSummaryAndPoints teamScore={matchup.opponent?.scores} matchupGames={gamesPerMatchup} isBlindOrAbsent={isOpponentVacantOrAbsent} currentBreakpoint={currentBreakpoint}/>}</div></Stack></div>
        </Stack>
        <Stack direction="horizontal" gap={0} className="d-block d-sm-none my-1">
            <div>{showMatchupDetails && <GameSummaryAndPoints teamNumber={teamDetails.number} teamScore={matchup.scores} currentBreakpoint={currentBreakpoint}/>}</div>
            <div>{showMatchupDetails && <GameSummaryAndPoints teamNumber={opponent.number} teamScore={matchup.opponent?.scores} matchupGames={gamesPerMatchup} isBlindOrAbsent={isOpponentVacantOrAbsent} currentBreakpoint={currentBreakpoint}/>}</div>
            <div className="bls-matchup-mobile-actions">
                {showMatchupDetails && <button type="button" className="bls-matchup-mobile-action" aria-expanded={detailsExpanded} aria-controls={detailsId} onClick={onToggleDetails}>{detailsExpanded ? <><BoxArrowUp/> Hide Details</> : <><BoxArrowDown/> Show Details</>}</button>}
                {compareUrl && <Link className="bls-matchup-mobile-action" to={compareUrl}><ArrowLeftRight/> Team Compare</Link>}
            </div>
        </Stack>
        </CardBody>
        {showMatchupDetails && <CardBody id={detailsId} className={`p-0 mx-1 my-1 ${detailsExpanded ? "d-block" : "d-none"}`}>
            {detailsExpanded && <MatchupDetailsDisplay teamDetails={teamDetails} matchup={matchup} currentBreakpoint={currentBreakpoint}/>}
        </CardBody>}
        <div className="my-auto"/>
    </Card>;
};

interface LeagueTeamMatchupsProps { leagueDetails: LeagueDetails | null; teamDetails: TrackedLeagueTeam; currentBreakpoint: Breakpoint; leagueDetailsLoading: boolean; }
const TeamScoreboard: FC<LeagueTeamMatchupsProps> = ({leagueDetails, teamDetails, leagueDetailsLoading, currentBreakpoint}) => {
    const today = moment();
    const showPam = normalizedTeamName(teamDetails.name) === "pinsgoboom";
    const scheduled = teamDetails.matchups.filter(matchup => matchup.scheduledDate);
    const current = scheduled.filter(matchup => !matchup.scheduledDate?.isAfter(today, "day")).slice(-1)[0] ?? scheduled[0];
    const [selectedWeek, setSelectedWeek] = useState<number>();
    const [showAllWeeks, setShowAllWeeks] = useState(false);
    const [detailsExpanded, setDetailsExpanded] = useState(false);
    const [expandedWeeks, setExpandedWeeks] = useState<ReadonlySet<number>>(() => new Set());
    const scrollPosition = useRef<number | undefined>(undefined);
    useLayoutEffect(() => {
        if (scrollPosition.current == null) return;
        window.scrollTo({top: scrollPosition.current, behavior: "instant"});
        scrollPosition.current = undefined;
    }, [selectedWeek, showAllWeeks]);
    const titleId = useId();
    const matchupId = useId();
    const selected = teamDetails.matchups.find(matchup => matchup.week === selectedWeek) ?? current ?? teamDetails.matchups[0];

    return <details open id="bls-current-week" className="bls-matchup-week-anchor bls-scoreboard bls-team-panel" aria-labelledby={titleId}
        onFocus={event => {
            if (event.target === event.currentTarget) {
                setSelectedWeek(undefined);
                setShowAllWeeks(false);
            }
        }} tabIndex={-1}>
        <summary id={titleId}>
            Matchup Scoreboard
            <span className="bls-landing" aria-hidden="true"/>
        </summary>
        {leagueDetailsLoading && <div className="card-body"><Loader/></div>}
        {selected ? <>
            {teamDetails.matchups.length > 1 && <div className="bls-scoreboard-actions">
                <button type="button" className="btn btn-sm btn-outline-primary" aria-controls={matchupId}
                    onClick={() => {
                        scrollPosition.current = window.scrollY;
                        setShowAllWeeks(showAll => !showAll);
                    }}>{showAllWeeks ? "Show one week" : "Show all weeks"}</button>
            </div>}
            {!showAllWeeks && <div className="bls-scoreboard-weeks" role="group" aria-label="Season matchups">
                {teamDetails.matchups.map(matchup => {
                    const hasScores = Boolean(matchup.scores?.games.length);
                    const isLater = matchup.scheduledDate?.isAfter(today, "day");
                    const status = matchup.resultsUnavailable ? "Unavailable" : isLater ? "Scheduled" : "Pending";
                    return <button data-match-week={matchup.week} key={matchup.week} type="button" aria-pressed={matchup === selected} aria-controls={matchupId}
                        onClick={() => {
                            setShowAllWeeks(false);
                            scrollPosition.current = window.scrollY;
                            setSelectedWeek(matchup.week);
                        }}>
                        <span>{leagueDetails?.bowlingDays?.durationUnit ?? "WK"} {twoDigitNumberFormat.format(matchup.week)}</span>
                        <time dateTime={matchup.scheduledDate?.format("YYYY-MM-DD")}>{matchup.scheduledDate?.format("MMM D") ?? "Date TBD"}</time>
                        <strong>{hasScores ? matchup.pointsWonLost.join("–") : status}</strong>
                    </button>;
                })}
            </div>}
            <div id={matchupId} className="bls-scoreboard-matchups">
                {(showAllWeeks ? teamDetails.matchups : [selected]).map(matchup => <MatchupDisplay
                    key={matchup.week} leagueDetails={leagueDetails} matchup={matchup}
                    teamDetails={teamDetails} currentBreakpoint={currentBreakpoint} showPam={showPam} detailsExpanded={showAllWeeks ? expandedWeeks.has(matchup.week) : detailsExpanded}
                    onToggleDetails={() => {
                        if (!showAllWeeks) {
                            setDetailsExpanded(expanded => !expanded);
                            return;
                        }
                        setExpandedWeeks(previous => {
                            const next = new Set(previous);
                            if (next.has(matchup.week)) next.delete(matchup.week);
                            else next.add(matchup.week);
                            return next;
                        });
                    }}/>)}
            </div>
        </> : <p>No matchups available.</p>}
    </details>;
};

const LeagueTeamMatchup: FC<LeagueTeamMatchupsProps> = props => <TeamScoreboard key={props.teamDetails.id} {...props}/>;

export default LeagueTeamMatchup;
