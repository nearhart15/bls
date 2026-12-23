import {TeamLogo} from "../team-logo";
import {competitionRanks} from "../../../data/player/ranking";
import {type CSSProperties, type ReactNode, useId, useState} from "react";
import {Link} from "react-router";
import "../../../sass/leaderboard-podium.scss";

export interface LeaderboardEntry {
    id: string;
    name: string;
    games: number;
    team?: string;
    value: number;
}

interface Props {
    entries: LeaderboardEntry[];
    metric: string;
    minimum?:number;
    scope: string;
    formatValue: (value: number) => string;
    filters: ReactNode;
    lowerIsBetter?: boolean;
}

function rankEntries(entries: LeaderboardEntry[]) {
    const ranks = competitionRanks(entries, entry => entry.value);
    return entries.map((entry,i) => ({...entry,rank:ranks[i]}));
}

function PodiumValue({value}: {value: string}) {
    const style = {"--podium-value-width": Math.max(1, value.length * 0.72)} as CSSProperties;
    return <strong className="bls-podium-value" style={style}>{value}</strong>;
}

export function LeaderboardPodium({entries, minimum, metric, scope, formatValue, filters, lowerIsBetter}: Props) {
    const resultsId = useId();
    const ranked = rankEntries(entries);
    const [search,setSearch]=useState("");
    const matches=search.trim()?ranked.filter(row=>(row.name+" "+(row.team??"")).toLowerCase().includes(search.trim().toLowerCase())):[];

    return <div className="bls-podium">
        <header className="bls-podium-header">
            <h1>Leaderboard</h1>
            <p>{scope}</p>
        </header>
        <div className="bls-podium-filters">{filters}</div>
        {ranked.length > 0 && <section className="bls-podium-stage" aria-label={metric + " leaders"}>
            <div className="bls-podium-stage-label">
                <h2>{metric}</h2>
                {minimum && <small>Default eligibility · 9 games across both sources. Fewer than 9 is provisional.</small>}
                {lowerIsBetter && <span>Lower is better</span>}
            </div>
            <ol className="bls-podium-places">
                {ranked.slice(0, 3).map(entry => <li key={entry.id} tabIndex={-1} id={resultsId+entry.id} data-place={entry.rank}>
                    <Link to={"/player/" + entry.id}>
                        <span className="bls-podium-place">Rank {entry.rank}</span>
                        <PodiumValue value={formatValue(entry.value)} />
                        <span className="bls-podium-name">{entry.name}<span aria-hidden="true"> ↗</span></span>
                        {entry.team && <span className="bls-podium-team">{entry.team}</span>}<span className="bls-podium-games">{entry.games<9 && "Provisional · "}{entry.games.toLocaleString()} {entry.games === 1 ? "game" : "games"}</span>
                    </Link>
                </li>)}
            </ol>
        </section>}
        {ranked.length>0&&<div className="rank-search py-2">
            <label className="d-block">Find a bowler
            <input className="form-control" type="search" aria-label="Find my rank" placeholder="Find my rank by name or team" value={search} onChange={e=>{setSearch(e.target.value);}}/></label>
            {search.trim()&&<div role="status" style={{maxHeight:"25vh",overflowY:"auto"}}>
            {!matches.length&&"No eligible bowler matches."}
            {matches.map(row=><button className="btn d-block text-start" key={row.id} onClick={()=>{
                setSearch("");
                window.requestAnimationFrame(()=>{const target=document.getElementById(resultsId+row.id);target?.focus({preventScroll:true});target?.scrollIntoView({block:"center"});});
            }}>#{row.rank} · {row.name}{row.team && <> · <TeamLogo name={row.team} compact/>{row.team}</>} · {formatValue(row.value)}</button>)}</div>}
        </div>}
        {(ranked.length===0||ranked.length>3)&&<section className="bls-podium-results" aria-labelledby={resultsId}>
            <div className="bls-podium-results-header">
                <h2 id={resultsId}>More rankings</h2>
                <span role="status">{ranked.length.toLocaleString()} total</span>
            </div>
            {ranked.length === 0 ? <p className="bls-podium-empty">No bowlers match the selected filters.</p> : <table>
                <thead><tr><th scope="col">Rank</th><th scope="col">Bowler</th><th scope="col">Games</th><th scope="col">{metric}</th></tr></thead>
                <tbody>
                    {ranked.slice(3).map(entry => <tr key={entry.id} tabIndex={-1} id={resultsId+entry.id}>
                        <td>{entry.rank}</td>
                        <th scope="row"><Link to={"/player/" + entry.id}>{entry.name}</Link>
                            {entry.team && <span className="bls-podium-team"><TeamLogo name={entry.team} compact/>{entry.team}</span>}
                        </th>
                        <td>{entry.games<9 && "Provisional · "}{entry.games.toLocaleString()}</td>
                        <td>{formatValue(entry.value)}</td>
                    </tr>)}
                </tbody>
            </table>}
        </section>}
    </div>;
}
