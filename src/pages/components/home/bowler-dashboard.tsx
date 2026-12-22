import SeasonStory from "./season-story";
import {useId, useRef, useState} from "react";
import {apiStats} from "../../../data/player/api-player-data";
import {ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Trophy} from "react-bootstrap-icons";
import {Link} from "react-router";

import {normalizedTeamName as teamKey} from "../../../data/league/league-comparison";
import {beerSheetFetcher, type BeerStanding} from "../../../data/league/beer-sheet";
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

export function SeriesRecap({series, absent}: {absent?:string; series: PlayedSeries[]}) {
    const recap = useRef<HTMLElement>(null);
    const [selected, pick] = useState(0);
    const position = Math.min(selected, Math.max(0, series.length - 1));
    const latest = series[position];
    if (!latest) return null;
    const comparable = series.filter(item => item.scores.length === series[0].scores.length).slice(0, 5);
    return <div className="bb-home-history">
        <section ref={recap} className="bb-home-card bb-home-latest">
            <header>
                <h2>{position ? "Past series" : "Last series bowled"}</h2>
                <div className="night-picker">
                    {series.length > 1 && <button type="button" aria-label="Older series" disabled={position === series.length - 1}
                        onClick={() => { pick(position + 1); }}><ChevronLeft/></button>}
                    <time dateTime={latest.date}>{shortDate.format(new Date(latest.date))}</time>
                    {series.length > 1 && <button type="button" aria-label="Newer series" disabled={!position}
                        onClick={() => { pick(position - 1); }}><ChevronRight/></button>}
                </div>
            </header>
            <p>{latest.week ? `Week ${latest.week} · ` : ""}Scratch scores{!position && absent && <> · Absent {shortDate.format(new Date(absent))}</>}</p>
            <dl className="bb-home-values" aria-live="polite" aria-atomic="true">
                {latest.scores.map((score, i) => <div key={i}><dt>Game {i + 1}</dt><dd>{score}</dd><svg className="score-ring" aria-hidden="true" viewBox="0 0 110 110"><circle cx="55" cy="55" r="50"/><circle cx="55" cy="55" r="50" pathLength="300" strokeDasharray={score+" 300"} style={{strokeDashoffset:"calc("+score+" * (1 - var(--in, 1)))"}}/></svg></div>)}
                <div className="bb-home-total"><dt>Series</dt><dd>{total(latest)}</dd></div>
            </dl>
        </section>
        {comparable.length > 1 && <section className="bb-home-card bb-home-trend">
            <header><h2>Recent series</h2><span>{comparable[0].scores.length} games each</span></header>
            <ol>
                {comparable.map((item, i) => <li key={i}><button type="button" aria-pressed={item === latest} onClick={() => {
                    pick(series.indexOf(item));
                    recap.current?.scrollIntoView?.({block:"nearest"});
                }}>
                    <time dateTime={item.date}>{shortDate.format(new Date(item.date))}</time>
                    <span aria-hidden="true"><span style={{width: `${100 * total(item) / (300 * item.scores.length)}%`}}/></span>
                    <strong>{total(item)}</strong></button>
                </li>)}
            </ol>
        </section>}
    </div>;
}

function SheetSeries({player}: {player: PlayerListEntry}) {
    const series = useRecentSeries(player, true);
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


function PinRack() {
    const fill = useId();
    return <svg className="pin-rack" aria-hidden="true" viewBox="0 0 360 235">
        <defs>
            <linearGradient id={fill}>
                <stop stopColor="#516c96"/><stop offset=".18" stopColor="#d5e8ff"/>
                <stop offset=".38" stopColor="white"/><stop offset=".72" stopColor="#92aace"/>
                <stop offset=".95" stopColor="#263b62"/><stop offset="1" stopColor="#75b6ff"/>
            </linearGradient>
        </defs>
        {[-3, -1, 1, 3, -2, 0, 2, -1, 1, 0].map((lane,i) => {
            const row = i<4 ? 0 : i<7 ? 1 : i<9 ? 2 : 3;
            return <g key={i} transform={"translate("+(180+lane*39)+" "+(10+row*10)+") scale("+(.78+.07*row)+")"}>
                <g style={{transform:"translate(calc("+lane*26+"px * (1 - var(--in, 1))), calc("+(4-row)*-36+"px * (1 - var(--in, 1))))"}}>
                    <ellipse cy="181" rx="39" ry="7" fill="#010613" opacity=".66"/>
                    <path d="M-18 179Q-42 144-20 96Q-4 62-16 31C-31 -11 31 -11 16 31Q4 62 20 96Q42 144 18 179Q0 184-18 179" fill={"url(#"+fill+")"} stroke="#1a3153" strokeWidth="1.5"/>
                    <path d="M-13 43Q0 47 13 43L12 52Q0 56-12 52ZM-12 57Q0 61 12 57L13 66Q0 70-13 66Z" fill="#df1b3a"/>
                    <path d="M-20 138Q-20 121-13 108" stroke="white" strokeWidth="4" strokeLinecap="round" opacity=".64" fill="none"/>
                </g>
            </g>;
        })}
    </svg>;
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
            {selected && <div className="division-focus"><strong>#{selected.place}</strong><div>{selected.name}<small>{selected.won} won · {selected.lost} lost</small></div><PinRack/></div>}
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
        {stats.games > 0 && stats.highGame > 0 && stats.highSeries > 0 && stats.average != null && Number.isFinite(stats.average) &&
            <SeasonStory name={player.name} team={teams[0]} games={stats.games} average={average.format(stats.average)}
                highGame={stats.highGame} highSeries={stats.highSeries}/>}
        <div className="bb-home-hero" tabIndex={-1} aria-live="polite" aria-atomic="true">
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
