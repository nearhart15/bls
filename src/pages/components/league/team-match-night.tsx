import {Match} from "../../night";
import {TeamLogo} from "../team-logo";
import {useReplay} from "../replay";
import {jumpToScoreboard} from "./jump-to-scoreboard";
import {type FC, type ReactNode, useEffect, useId, useState} from "react";
import {Link} from "react-router";
import moment from "moment";
import {beerSheetFetcher, type BeerLeagueData} from "../../../data/league/beer-sheet";
import {useDesign} from "../theme";
import TeamSheetRoster from "./team-sheet-roster";
import {useCachedFetcher} from "../cache/data-loader";
import type {TrackedLeagueTeam} from "../../../data/league/league-team-details";
import type {LeagueDetails} from "../../../data/league/league-details";
import type {LeagueMatchup} from "../../../data/league/league-matchup";
import {opponentDisplay} from "../../../data/league/opponent-display";
import {matchupComparisonUrl, normalizedTeamName} from "../../../data/league/league-comparison";
import {matchupSchedule} from "./league-matchup-schedule";
import "../../../sass/team-match-night.scss";

const numberFormat = Intl.NumberFormat("en-US", {maximumFractionDigits: 1});
const statValue = (value: number | undefined) =>
    value != null && Number.isFinite(value) && value !== Number.MAX_SAFE_INTEGER ? numberFormat.format(value) : "—";

interface TeamMatchNightProps {
    team: TrackedLeagueTeam;
    league: LeagueDetails | null;
    leagueOngoing: boolean;
    children?: ReactNode;
}

function teamSnapshot(team: TrackedLeagueTeam, data: BeerLeagueData) {
    const date = moment(data?.league?.date ?? "", ["MM/DD/YYYY", "YYYY-MM-DD"], true);
    const teamName = normalizedTeamName(team.name);
    const standing = date.isValid() && teamName && team.matchups.some(matchup => matchup.scheduledDate?.isSame(date, "day"))
        ? data?.standings.find(row => row.number === team.number && normalizedTeamName(row.name) === teamName)
        : undefined;
    if (!standing || !Number.isSafeInteger(standing.place) || standing.place < 1) return undefined;
    const players = data.teams?.find(row => row.number === team.number && normalizedTeamName(row.name) === teamName)?.players;
    const topSeries = standing.division && standing.highHandicapSeries > 0 &&
        data.standings.every(row => row.division !== standing.division || row.highHandicapSeries <= standing.highHandicapSeries);
    return {date, standing, players, topSeries, leagueName: data.league?.name};
}

function GameMargins({margins, team, opponent}: {margins: number[]; team: string; opponent: string}) {
    const {step, controls} = useReplay(margins.length, 1400);
    const scale = Math.max(1, ...margins.map(Math.abs));
    return <div className="bb-margins">
        <div>Handicap pin margin · {team} vs {opponent}</div>
        {margins.map((margin, i) => <div key={i} className="bb-margin" data-current={step === i + 1}>
            <span>G{i + 1}</span>
            <span className="bb-zero" aria-hidden="true">
                <i data-loss={margin < 0} style={{transform: "scaleX(" + Math.abs(margin) / scale + ")"}}/>
            </span>
            <span>{margin === 0 ? "Tie" : margin > 0 ? "+" + margin : margin}</span>
        </div>)}
        <small>+ {team} · − {opponent}</small>
        {controls("Match Recap")}
        {step > 0 && <div role="status">Game {step} · {margins[step - 1] === 0 ? "Tie" :
            (margins[step - 1] > 0 ? team : opponent) + " by " + Math.abs(margins[step - 1]) + " with handicap"}</div>}
    </div>;
}

function MatchGames({match, team, opponent}: {match: LeagueMatchup; team: string; opponent: string}) {
    const home = match.scores;
    const away = match.opponent?.scores;
    if (!home?.games.length || !away || away.games.length !== home.games.length ||
        match.opponent?.absent || match.opponent?.vacant || match.resultsUnavailable) return null;
    const games = home.games.map((game, i) => [game, away.games[i]]);
    const margins = games.map(([a, b]) => a.hdcpScore - b.hdcpScore);
    const scores = [...games, [home.series, away.series]];
    const winIndex = games.findIndex(([a, b]) => a.pointsWon > b.pointsWon && a.hdcpScore > b.hdcpScore);
    const margin = winIndex >= 0 ? home.games[winIndex].hdcpScore - away.games[winIndex].hdcpScore : 0;
    return <div className="bb-match-games">
        <div className="table-responsive">
            <table aria-label="Team scores with handicap">
                <thead><tr><th scope="col">With handicap</th>
                    {games.map((_, i) => <th scope="col" key={i}>G{i + 1}</th>)}<th scope="col">Series</th>
                </tr></thead>
                <tbody>{[team, opponent].map((name, side) => <tr key={side}>
                    <th scope="row">{name}</th>
                    {scores.map((pair, i) => <td key={i}>
                        {pair[side].pointsWon > pair[1 - side].pointsWon
                            ? <strong>{statValue(pair[side].hdcpScore)}<span className="visually-hidden"> won</span></strong>
                            : statValue(pair[side].hdcpScore)}
                    </td>)}
                </tr>)}</tbody>
            </table>
        </div>
        {winIndex > 0 && margin > 0 && <p>{team} took Game {winIndex + 1} by {statValue(margin)} {margin === 1 ? "pin" : "pins"}.</p>}
        {margins.every(Number.isFinite) && <GameMargins key={match.week} margins={margins} team={team} opponent={opponent}/>}
    </div>;
}

interface BriefingProps extends TeamMatchNightProps {
    snapshot?: ReturnType<typeof teamSnapshot>;
    custom: boolean;
}

function PublishedBriefing(props: BriefingProps) {
    const {data} = useCachedFetcher(beerSheetFetcher, "beer-sheet");
    return <TeamBriefing {...props} snapshot={data ? teamSnapshot(props.team, data) : undefined}/>;
}

const TeamMatchNight: FC<TeamMatchNightProps> = props => {
    const custom = useDesign() !== undefined;
    const needsSheet = props.leagueOngoing;
    return needsSheet ? <PublishedBriefing {...props} custom={custom}/> : <TeamBriefing {...props} custom={custom}/>;
};

function TeamBriefing({team, league, children, custom, snapshot}: BriefingProps) {
    const titleId = useId();
    const [detailsOpen, setDetailsOpen] = useState(false);
    const {nextMatchup, lastMatchup, pendingMatchups} = matchupSchedule(team.matchups);
    const featured = nextMatchup ?? lastMatchup;
    const opponent = opponentDisplay(league, featured?.opponent);
    const lastOpponent = opponentDisplay(league, lastMatchup?.opponent);
    const featuredDate = nextMatchup?.scheduledDate ?? (lastMatchup?.bowlDate?.isValid() ? lastMatchup.bowlDate : lastMatchup?.scheduledDate);
    const lastDate = lastMatchup?.bowlDate?.isValid() ? lastMatchup.bowlDate : lastMatchup?.scheduledDate;
    const lanes = featured?.lanes.filter(lane => Number.isInteger(lane) && lane > 0) ?? [];
    const comparison = featured && !featured.opponent?.absent && !featured.opponent?.vacant
        ? matchupComparisonUrl(league, team, featured) : null;
    const practiceStart = league?.bowlingDays?.startTime;
    const fixtureNote = nextMatchup
        ? practiceStart?.isValid() && `Practice starts ${practiceStart.format("h:mm a")}`
        : "No upcoming matchups scheduled.";
    const hasLastScores = (lastMatchup?.scores?.games.length ?? 0) > 0;
    const hasLastPoints = hasLastScores && Boolean(lastMatchup?.opponent?.scores?.games.length || lastMatchup?.opponent?.absent || lastMatchup?.opponent?.vacant);
    const previousMeeting = lastMatchup?.opponent?.teamId && hasLastPoints
        ? team.matchups.filter(match => match.week < lastMatchup.week &&
            match.opponent?.teamId === lastMatchup.opponent?.teamId &&
            match.scores?.games.length && match.opponent?.scores?.games.length && !match.resultsUnavailable)
            .sort((a, b) => b.week - a.week)[0] : undefined;
    const hasSchedule = team.matchups.some(matchup => matchup.scheduledDate?.isValid());
    const currentRank = team.currentRank.trim();
    const standing = snapshot?.standing;
    useEffect(()=>{
        if(!standing||!window.location.hash.includes("focus=record"))return;
        const target=document.getElementById("record-note")??document.getElementById("team-record");
        target?.focus({preventScroll:true});
        target?.scrollIntoView({block:"center"});
    },[standing]);
    const rank = /^[1-9]\d*$/.test(currentRank) ? currentRank : snapshot ? <span>
        {snapshot.standing.place}
        <span className="visually-hidden">{snapshot.standing.division ? ` in ${snapshot.standing.division} division` : ""} as of {snapshot.date.format("MMM D, YYYY")}</span>
    </span> : "—";
    const jump = hasSchedule && <button type="button" className="bls-match-night-jump" onClick={jumpToScoreboard}>
        {pendingMatchups.length?"Pending result · W"+Math.max(...pendingMatchups.map(m=>m.week)):"Jump to current week"} <span aria-hidden="true">↓</span>
    </button>;
    const seasonStats = [
        ["Starting average", team.teamStats?.average],
        ["Starting handicap", team.teamStats?.handicap],
        ["Low game", team.teamStats?.lowGame],
        ["High game", team.teamStats?.highGame],
        ["Low series", team.teamStats?.lowSeries],
        ["High series", team.teamStats?.highSeries],
    ] as const;

    function openWeek(week:number) {
        jumpToScoreboard();
        requestAnimationFrame(()=>{
            const button=document.querySelector<HTMLButtonElement>('[data-match-week="'+week+'"]');
            button?.click();
            requestAnimationFrame(()=>{
                button?.focus({preventScroll:true});
                button?.scrollIntoView({block:"center",behavior:"instant"});
            });
        });
    }
    const g=lastMatchup?.scores?.games[0],other=lastMatchup?.opponent?.scores?.games[0]
    const diff=g&&other?g.hdcpScore-other.hdcpScore:null
    return <section className="bls-match-night" aria-labelledby={titleId}>
        {lastMatchup && <>
    <div className="night-nav"><a href="#/league">{league?.season} · {team.name}</a><button onClick={()=>{ openWeek(lastMatchup.week); }}>Latest result</button></div>
    <Match a={team.name??'Home'} b={lastOpponent.name} result={hasLastPoints?lastMatchup.pointsWonLost.join('–'):'vs'} meta={[lastDate?.format('MMM D, YYYY'),'Week '+lastMatchup.week,lastMatchup.lanes.filter(Boolean).length?'Lanes '+lastMatchup.lanes.filter(Boolean).join(' / '):''].filter(Boolean).join(' · ')} note={diff!==null&&Number.isFinite(diff)?'Game 1 '+(diff===0?'tied':(diff>0?'won':'lost')+' by '+Math.abs(diff)+' pins')+' · with handicap':'Last recorded matchup'}/></>}
    <header tabIndex={-1} id="team-record" className="bls-match-night-heading">
            <div>
                <p className="bls-match-night-kicker">{custom ? [`Team ${team.number}`, standing?.division, snapshot?.leagueName ?? league?.name].filter(Boolean).join("  /  ") : `Team briefing · #${team.number}`}</p>
                <h2 className={lastMatchup?"visually-hidden":undefined} id={titleId}><TeamLogo name={team.name}/>{team.name ?? "Your team"}</h2>
                {!custom && <p className="bls-match-night-context">{[league?.season, league?.name, league?.center].filter(Boolean).join(" · ")}</p>}
            </div>
            {custom ? <>

                <dl className="bb-team-stats">
                    <div><dt>Place</dt><dd>{standing ? "#" + standing.place : rank}</dd></div>
                    <div><dt>Points</dt><dd>{statValue(standing?.won ?? team.pointsWonLost[0])}–{statValue(standing?.lost ?? team.pointsWonLost[1])}</dd></div>
                    <div><dt>{standing ? "Team avg" : "High game"}</dt><dd>{statValue(standing?.average ?? team.teamStats?.highGame)}</dd></div>
                    <div><dt>High series</dt><dd>{statValue(standing?.highScratchSeries ?? team.teamStats?.highSeries)}</dd></div>
                </dl>
            </> : jump}
        </header>
        {custom && <div className="bb-match-source">
            <span>{snapshot ? "A.B.C. league sheet · " + snapshot.date.format("MMM D, YYYY") : ["BinBin", league?.season, league?.center].filter(Boolean).join(" · ")}</span>
            {snapshot && <Link to="/beer-league">Division standings <span aria-hidden="true">→</span></Link>}
            {jump}
        </div>}
        {standing && (standing.won !== team.pointsWonLost[0] || standing.lost !== team.pointsWonLost[1] || standing.scratchPins !== team.teamStats?.scratchPins) &&
            <details className="clean-detail"><summary id="record-note">Why the records differ</summary><p>Official A.B.C. · {standing.scratchPins?.toLocaleString()} scratch pins.
                {" "}BinBin calculates {team.pointsWonLost.join("–")} · {team.teamStats?.scratchPins?.toLocaleString()} pins including team absence credits.</p></details>}
        <div className="bls-match-night-grid" style={nextMatchup?undefined:{gridTemplateColumns:"1fr"}}>
            {(nextMatchup||!lastMatchup)&&<article className="bls-match-night-fixture">
                <div className="bls-match-night-fixture-top">
                    {nextMatchup ? <button className="btn btn-outline-primary btn-sm" onClick={()=>{ openWeek(nextMatchup.week); }}>Up next</button> : <h3>Your schedule</h3>}
                    {featured && <span>{league?.bowlingDays?.durationUnit === "WK" ? "Week " : "Matchup "}{featured.week}</span>}
                </div>
                {featured ? <>
                    <p className="bls-match-night-date">{featuredDate?.format("dddd, MMM D, YYYY")}</p>
                    <div className="bls-match-night-pairing">
                        <div className="bls-match-night-opponent">
                            <span>Against {opponent.number != null ? "#" + opponent.number : ""}</span>
                            <strong><TeamLogo name={opponent.name}/>{opponent.name}</strong>
                        </div>
                        <div className="bls-match-night-lanes">
                            <span>{lanes.length === 1 ? "Lane" : "Lanes"}</span>
                            {lanes.length > 0 ? <strong>{lanes.join(" / ")}</strong> : <p>To be assigned</p>}
                        </div>
                    </div>
                    {(comparison || fixtureNote) && <footer className="bls-match-night-fixture-footer">
                        {comparison && <Link to={comparison}>Compare teams <span aria-hidden="true">→</span></Link>}
                        {fixtureNote && <p className="bls-match-night-note">{fixtureNote}</p>}
                    </footer>}
                </> : <p className="bls-match-night-no-data">{pendingMatchups.length > 0 ? "No upcoming matchups scheduled. Earlier matchups are awaiting results." : "No matchups are posted yet. The team’s schedule will appear here when available."}</p>}
            </article>}
            <article className="bls-match-night-result">
                {lastMatchup ? <>
                    <h3>Game breakdown</h3>
                    {!nextMatchup && comparison && <Link to={comparison}>Compare teams</Link>}

                    {!hasLastPoints && <p>Points not yet available</p>}
                    {custom && previousMeeting && <details className="bb-rematch">
                        <summary>Previous meeting · points won</summary>
                        {[previousMeeting, lastMatchup].map(match => <div key={match.week}>
                            Week {match.week} · {match.pointsWonLost[0]}
                            <meter aria-label={"Points won in week " + match.week} min={0}
                                max={Math.max(1, ...[previousMeeting, lastMatchup].map(item => item.pointsWonLost[0] + item.pointsWonLost[1]))}
                                value={match.pointsWonLost[0]}/>
                        </div>)}
                    </details>}
                    {custom && <MatchGames match={lastMatchup} team={team.name ?? "Your team"} opponent={lastOpponent.name}/>}
                </> : <p className="bls-match-night-no-data">No results recorded yet.</p>}
            </article>
        </div>
        {(pendingMatchups.length > 1 || (!lastMatchup || !hasSchedule) && pendingMatchups.length>0) && <p className="bls-match-night-pending" role="status">
            <strong>{custom && "BinBin · "}{pendingMatchups.length} {pendingMatchups.length === 1 ? "matchup awaiting results" : "matchups awaiting results"}</strong>
            <span>W{pendingMatchups[0].week} · {pendingMatchups[0].scheduledDate?.format("MMM D")}{pendingMatchups.length > 1 ? " – " + pendingMatchups[pendingMatchups.length - 1].scheduledDate?.format("MMM D, YYYY") : ", " + pendingMatchups[0].scheduledDate?.format("YYYY")}</span>
        </p>}
        {custom && snapshot?.topSeries && <p className="bb-division-highlight">
            <span>Division high series with handicap</span> <strong>{statValue(snapshot.standing.highHandicapSeries)}</strong>
            <span>{team.name} · A.B.C. · {snapshot.date.format("MMM D")}</span>
        </p>}
        {custom && snapshot?.players && snapshot.players.length > 0 && <details className="clean-detail"><summary>Official A.B.C. roster</summary><TeamSheetRoster number={team.number} players={snapshot.players} heading="Season totals"/></details>}

        {!custom && <dl className="bls-match-night-standing">
            <div><dt>Division</dt><dd>{team.division || "—"}</dd></div>
            <div><dt>Current rank</dt><dd>{rank}</dd></div>
            <div><dt>BinBin season points won</dt><dd>{statValue(team.pointsWonLost[0])}</dd></div>
            <div><dt>BinBin season points lost</dt><dd>{statValue(team.pointsWonLost[1])}</dd></div>
        </dl>}
        <details className="bls-match-night-details" onToggle={event => { setDetailsOpen(event.currentTarget.open); }}>
            <summary>{custom && "BinBin · "}Season numbers &amp; trend <span aria-hidden="true" className="bb-disclosure">⌄</span></summary>
            {detailsOpen && <div className="bls-match-night-details-body">
                <dl className="bls-match-night-season-stats">
                    {custom && <>
                        <div><dt>Division</dt><dd>{team.division || "—"}</dd></div>
                        <div><dt>Current rank</dt><dd>{/^[1-9]\d*$/.test(currentRank) ? currentRank : "—"}</dd></div>
                        <div><dt>BinBin season points won</dt><dd>{statValue(team.pointsWonLost[0])}</dd></div>
                        <div><dt>BinBin season points lost</dt><dd>{statValue(team.pointsWonLost[1])}</dd></div>
                    </>}
                    {seasonStats.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{statValue(value)}</dd></div>)}
                </dl>
                {children}
            </div>}
        </details>
    </section>;
}

export default TeamMatchNight;
