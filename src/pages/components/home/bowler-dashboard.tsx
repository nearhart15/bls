import {apiStats} from "../../../data/player/api-player-data";
import {ArrowRight, ArrowUpRight, Trophy} from "react-bootstrap-icons";
import {Link} from "react-router";

import {beerSheetFetcher, normalizePlayerName, type BeerStanding} from "../../../data/league/beer-sheet";
import {aggregatePlayerData, PLAYER_DETAIL_CACHE_CATEGORY, type PlayerListEntry} from "../../../data/player/player-aggregate";
import {useCachedFetcher} from "../cache/data-loader";
import type {DataSource} from "../data-source";
import {useRecentSeries} from "../player/use-recent-series";
import {bowlerSeasonPreview, bowlerTeamNames} from "./bowler-launchpad-data";

const shortDate = new Intl.DateTimeFormat("en-US", {month: "short", day: "numeric", timeZone: "UTC"});
const average = new Intl.NumberFormat("en-US", {maximumFractionDigits: 1});

interface PlayedSeries {
    date: string;
    week?: number;
    scores: number[];
}

function total(series: PlayedSeries) {
    return series.scores.reduce((sum, score) => sum + score, 0);
}

function SeriesRecap({series, absent}: {absent?:string; series: PlayedSeries[]}) {
    const latest = series[0];
    if (!latest) return null;
    const comparable = series.filter(item => item.scores.length === latest.scores.length).slice(0, 3);
    return <div className="bb-home-history">
        <section className="bb-home-card bb-home-latest">
            <header>
                <h2>Last series bowled</h2>
                <time dateTime={latest.date}>{shortDate.format(new Date(latest.date))}</time>
            </header>
            <p>{latest.week ? `Week ${latest.week} · ` : ""}Scratch scores{absent && <> · Absent {shortDate.format(new Date(absent))}</>}</p>
            <dl className="bb-home-values">
                {latest.scores.map((score, i) => <div key={i}><dt>Game {i + 1}</dt><dd>{score}</dd></div>)}
                <div className="bb-home-total"><dt>Series</dt><dd>{total(latest)}</dd></div>
            </dl>
        </section>
        {comparable.length > 1 && <section className="bb-home-card bb-home-trend">
            <header><h2>Recent series</h2><span>{latest.scores.length} games each</span></header>
            <ol>
                {comparable.map((item, i) => <li key={i}>
                    <time dateTime={item.date}>{shortDate.format(new Date(item.date))}</time>
                    <span aria-hidden="true"><span style={{width: `${100 * total(item) / (300 * item.scores.length)}%`}}/></span>
                    <strong>{total(item)}</strong>
                </li>)}
            </ol>
        </section>}
    </div>;
}

function SheetSeries({player}: {player: PlayerListEntry}) {
    const series = useRecentSeries(player);
    const stats = apiStats(player);
    const slots = stats?.latestSlots;
    return <SeriesRecap series={series} absent={slots?.length && slots.every(slot=>slot==="Absent") ? stats?.sheet?.league?.date ?? undefined : undefined}/>;
}

function FrameSeries({playerId, season}: {playerId: string; season?: string}) {
    // The player directory has already loaded and cached the frame rosters.
    const {data} = useCachedFetcher(() => aggregatePlayerData(playerId), PLAYER_DETAIL_CACHE_CATEGORY, playerId);
    const series = (data?.performanceSessions ?? [])
        .filter(item => item.season === season && item.stats.seriesStats.count > 0
            && item.stats.gameAverageN.length > 0 && item.stats.gameAverageN.every(count => count > 0))
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 3)
        .map(item => ({date: item.date, scores: item.stats.gameAverages}));
    return <SeriesRecap series={series}/>;
}

const records = [
    ["highHandicapSeries", "Best handicap series"],
    ["highScratchSeries", "Best scratch series"],
    ["highHandicapGame", "Best handicap game"],
    ["highScratchGame", "Best scratch game"],
] as const;

function TeamRecord({team, rows}: {team: BeerStanding; rows: BeerStanding[]}) {
    const record = records.find(([key]) => team[key] > 0 && rows.every(row => row[key] <= team[key]));
    if (!record) return null;
    const [stat, label] = record;
    return <section className="bb-home-card bb-home-record">
        <h2><Trophy aria-hidden="true"/>Team shout-out</h2>
        <p>{label} in the division <strong>{team[stat].toLocaleString("en-US")}</strong></p>
    </section>;
}

function teamKey(name: string) {
    return normalizePlayerName(name.replace(/&/g, "and"));
}

function DivisionPreview({teams}: {teams: string[]}) {
    const {data} = useCachedFetcher(beerSheetFetcher, "beer-league-import-v1");
    if (!data?.standings.length) return null;
    const keys = teams.map(teamKey);
    const selected = data.standings.find(row => keys.includes(teamKey(row.name)));
    const division = (selected ?? data.standings[0]).division;
    const rows = data.standings.filter(row => row.division === division).sort((a, b) => a.place - b.place);
    const preview = rows.slice(0, 4);
    if (selected && !preview.includes(selected)) preview[3] = selected;
    const week = data.league?.week;
    return <div className="bb-home-division">
        <section className="bb-home-card">
            <header>
                <h2>Division standings</h2>
                <Link to="/beer-league">View all <ArrowUpRight aria-hidden="true"/></Link>
            </header>
            <p>{[division, "A.B.C.", week && `Week ${week}`].filter(Boolean).join(" · ")}</p>
            <table>
                <thead><tr><th scope="col">#</th><th scope="col">Team</th><th scope="col">Won</th><th scope="col">Lost</th></tr></thead>
                <tbody>{preview.map(row => <tr key={row.number} className={row === selected ? "is-selected" : undefined}>
                    <td>{row.place}</td>
                    <th scope="row">{row.name}{row === selected && <span className="visually-hidden"> (selected team)</span>}</th>
                    <td>{row.won}</td><td>{row.lost}</td>
                </tr>)}</tbody>
            </table>
        </section>
        {selected && <TeamRecord team={selected} rows={rows}/>}
    </div>;
}

interface DashboardProps {
    player: PlayerListEntry;
    season?: string;
    source: DataSource;
}

export default function BowlerDashboard({player, season, source}: DashboardProps) {
    const stats = bowlerSeasonPreview(player, season);
    const teams = bowlerTeamNames(player, season);
    return <>
        <div className="bb-home-hero" aria-live="polite" aria-atomic="true">
            <div className="bb-home-identity">
                <p>{teams.join(" · ") || "Season snapshot"}</p>
                <h1 id="launchpad-title">{player.name}</h1>
            </div>
            <Link to={`/player/${encodeURIComponent(player.id)}`} className="bb-home-action">
                Player stats <ArrowRight aria-hidden="true"/>
            </Link>
            {stats.games > 0 ? <dl className="bb-home-values">
                <div><dt>Season avg</dt><dd>{stats.average != null && Number.isFinite(stats.average) ? average.format(stats.average) : "—"}</dd></div>
                <div><dt>High game</dt><dd>{stats.highGame || "—"}</dd></div>
                <div><dt>High series</dt><dd>{stats.highSeries || "—"}</dd></div>
                <div><dt>Games</dt><dd>{stats.games}</dd></div>
            </dl> : <p>No games recorded this season.</p>}
        </div>
        <div className="bb-home-recap">
            {stats.games > 0 && (source === "api" ? <SheetSeries player={player}/> : <FrameSeries playerId={player.id} season={season}/>)}
            <DivisionPreview teams={teams}/>
        </div>
    </>;
}
