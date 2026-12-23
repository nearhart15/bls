import {TeamLogo} from "../team-logo";
import {useMyPlayer} from "../my-player";
import {useId, useState, type ReactNode} from "react";
import {Card, Table} from "react-bootstrap";
import {Link} from "react-router";
import {normalizePlayerName, type BeerPlayer, type BeerStanding, type BeerTeam} from "../../../data/league/beer-sheet";
import {useDesign} from "../theme";
import TeamSheetRoster from "./team-sheet-roster";

interface StandingsProps {
    selectedTeam?:number;
    selectedDivision?:string|null;
    onTeam?:(number:number,division?:string|null)=>void;
    standings: BeerStanding[];
    teams: BeerTeam[];
    sheetDate?: string | null;
    renderPlayerName: (teamNumber: number, player: BeerPlayer) => ReactNode;
}

const points = new Intl.NumberFormat("en-US", {maximumFractionDigits: 2});
const divisionName = (division: string | null) => division || "No division listed";

interface TableProps {
    rows: BeerStanding[];
    selected: BeerStanding;
    choose: (number: number) => void;
}

function DivisionTable({rows, selected, choose}: TableProps) {
    const [expanded, setExpanded] = useState(false);
    const tableId = useId();
    const preview = rows.slice(0, 8);
    const outside = !preview.includes(selected);
    const visible = expanded ? rows : outside ? [...preview, selected] : preview;
    return <div>
        <div className="table-responsive" tabIndex={0} role="region" aria-label={divisionName(selected.division) + " standings table"}>
            <table id={tableId} className="bb-division-table" aria-label={divisionName(selected.division) + " standings"}>
            <thead><tr>
                <th scope="col" aria-label="Place">#</th><th scope="col">Team</th>
                <th scope="col" aria-label="Points won">W</th><th scope="col" aria-label="Points lost">L</th>
                <th scope="col" aria-label="Team average">Avg</th>
                <th scope="col" aria-label="Handicap">Hdcp</th>
                <th scope="col" aria-label="High scratch game">High gm</th>
                <th scope="col" aria-label="High scratch series">High ser</th>
            </tr></thead>
            <tbody>{visible.map(row => <tr key={row.number} className={row === selected ? "bb-selected" : undefined}>
                <td>{row.place}</td>
                <th scope="row"><button type="button" aria-pressed={row === selected} onClick={() => { choose(row.number); }}><TeamLogo name={row.name}/>{row.name}</button></th>
                <td>{points.format(row.won)}</td><td>{points.format(row.lost)}</td><td>{points.format(row.average)}</td>
                <td>{points.format(row.handicap)}</td>
                <td>{points.format(row.highScratchGame)}</td>
                <td>{points.format(row.highScratchSeries)}</td>
            </tr>)}</tbody>
        </table></div>
        <div className="bb-division-foot">
            <span>Rank follows the published league sheet.</span>
            {rows.length > 8 && <button type="button" aria-controls={tableId} aria-expanded={expanded}
                onClick={() => { setExpanded(!expanded); }}>{expanded ? "Show fewer" : `View all ${rows.length} teams`} <span aria-hidden="true">{expanded ? "↑" : "↓"}</span></button>}
        </div>
    </div>;
}

const metrics = [["Team average", "average"], ["High game", "highScratchGame"], ["High series", "highScratchSeries"]] as const;
function DivisionComparison({selected, opponent, comparison}: {selected: BeerStanding; opponent: BeerStanding; comparison: string | null}) {
    const pair = [selected, opponent];
    return <aside className="bb-division-compare" aria-label="Head to head">
        <p>Head to head</p>
        <h2>{selected.place <= 2 && opponent.place <= 2 ? "The top two" : "Team comparison"}</h2>
        {pair.map(row => <div className="bb-compare-key" key={row.number}><strong><TeamLogo name={row.name}/>{row.name}</strong> <span>#{row.place}</span></div>)}
        {metrics.map(([label, field]) => {
            const max = Math.max(1, selected[field], opponent[field]);
            return <div key={field} className="bb-compare-metric">
                <strong>{label}</strong>
                {pair.map(row => <div key={row === selected ? "selected" : "opponent"}>
                    <span className="visually-hidden">{row.name} </span>
                    <span className="bb-compare-bar" style={{transform: "scaleX(" + row[field] / max + ")"}}/>
                    <span>{points.format(row[field])}</span>
                </div>)}
            </div>;
        })}
        {comparison && <Link to={comparison}>Compare teams <span aria-hidden="true">→</span></Link>}
    </aside>;
}

export default function LeagueStandings({selectedTeam,selectedDivision,onTeam,standings, teams, sheetDate, renderPlayerName}: StandingsProps) {
    const id = useId();
    const custom = useDesign() !== undefined;
    const preferred = useMyPlayer("api");
    const [localTeam,setLocalTeam]=useState<number>();
    const teamNumber=onTeam?selectedTeam:localTeam;
    function setTeamNumber(n:number){
        if(onTeam)onTeam(n,standings.find(s=>s.number===n)?.division);
        else setLocalTeam(n);
    }
    const grouped = new Map<string | null, BeerStanding[]>();
    for (const row of standings) {
        const division = row.division || null;
        const rows = grouped.get(division) ?? [];
        rows.push(row);
        grouped.set(division, rows);
    }
    const divisions = [...grouped].map(([name, rows]) => ({name, rows: rows.sort((a, b) => a.place - b.place)}));
    if (divisions.length === 0) return <p className="text-body-secondary" role="status">Standings are unavailable for this sheet.</p>;

    const selected = standings.find(row => row.number === teamNumber)
        ?? (selectedDivision ? standings.find(row=>row.division===selectedDivision) : undefined)
        ?? standings.find(row => preferred?.teamId === "beer-team-" + row.number)
        ?? standings.find(row => normalizePlayerName(row.name) === "pinsgoboom")
        ?? divisions[0].rows[0];
    const divisionIndex = divisions.findIndex(division => division.rows.includes(selected));
    const division = divisions[divisionIndex];
    const leader = division.rows[0];
    const gap = leader.won - selected.won;
    const opponent = division.rows.find(row => row.number !== selected.number);
    const comparison = sheetDate && opponent ? "/team/compare?" + new URLSearchParams({
        source: "api", a: String(selected.number), b: String(opponent.number), sheet: sheetDate,
    }).toString() : null;
    const roster = teams.find(team => team.number === selected.number)?.players ?? [];
    const maxPoints = Math.max(1, ...division.rows.map(row => row.won));
    const leaders = division.rows.slice(0, 6);
    const chartRows = leaders.includes(selected) ? leaders : [...leaders, selected];

    let gapText = "Division leader";
    if (selected.number !== leader.number) {
        if (gap === 0) gapText = "Level on points with " + leader.name;
        else if (gap > 0) gapText = points.format(gap) + " points behind " + leader.name;
        else gapText = points.format(-gap) + " more points won than " + leader.name;
    }

    const controls = <div className="bls-standing-controls">
                <label>
                    Division
                    <select className="form-select" aria-label="Division" value={divisionIndex} onChange={event => {
                        const next = divisions[Number(event.target.value)];
                        if (next) {
                            const home = custom && next.rows.find(row => ["pinsgoboom", "hookersbowl", "hookersandbowl"].includes(normalizePlayerName(row.name)));
                            const mine = next.rows.find(row => preferred?.teamId === "beer-team-" + row.number);
                            setTeamNumber(mine?.number ?? (home ? home.number : next.rows[0].number));
                        }
                    }}>
                        {divisions.map(({name}, index) => <option key={index} value={index}>{divisionName(name)}</option>)}
                    </select>
                </label>
                <label>
                    Team
                    <select className="form-select" aria-label="Team" value={selected.number} onChange={event => {
                        setTeamNumber(Number(event.target.value));
                    }}>
                        {division.rows.map(row => <option key={row.number} value={row.number}>{row.name}</option>)}
                    </select>
                </label>
            </div>;

    return <section aria-labelledby={id + "-title"} className="bls-standings">
        {custom ? <>
            <header className="bb-division-controls">
                {controls}
                <h2 id={id + "-title"} aria-live="polite" aria-atomic="true">
                    <strong><TeamLogo name={selected.name} compact/>{selected.name} · #{selected.place}</strong> {gapText} · {points.format(selected.won)} points
                </h2>
                <div className="bb-points-track" aria-hidden="true">
                    <span style={{transform: "scaleX(" + Math.max(0, selected.won / maxPoints) + ")"}}/>
                </div>
            </header>
            <small className="d-md-none">↔ Scroll the table for more stats</small>
            <div className={opponent ? "bb-division-layout" : undefined}>
                <DivisionTable key={divisionIndex} rows={division.rows} selected={selected} choose={setTeamNumber}/>
                {opponent && <DivisionComparison selected={selected} opponent={opponent} comparison={comparison}/>}
            </div>
            {roster.length > 0 && <TeamSheetRoster number={selected.number} players={roster}
                heading={selected.name + " roster"} renderPlayerName={renderPlayerName}/>}
        </> : <>
        <header className="bls-standings-header">
            <h2 id={id + "-title"}>Division standings</h2>
            {controls}
        </header>
        <div className="bls-standing-layout">
            <div className="bls-standing-team">
                <div aria-live="polite" aria-atomic="true">
                    <div className="bls-standing-rank"><span>#{selected.place}</span><span>{divisionName(division.name)}</span></div>
                    <h3><TeamLogo name={selected.name}/>{selected.name}</h3>
                    <p className="bls-standing-gap">{gapText}</p>
                </div>
                <dl className="bls-standing-metrics">
                    <div><dt>Points won</dt><dd>{points.format(selected.won)}</dd></div>
                    <div><dt>Points lost</dt><dd>{points.format(selected.lost)}</dd></div>
                    <div><dt>Team average</dt><dd>{points.format(selected.average)}</dd></div>
                </dl>
                {comparison && opponent && <Link className="bls-standing-compare" to={comparison}>Compare with {opponent.name}<span aria-hidden="true">→</span></Link>}
                {roster.length > 0 && <details className="bls-standing-roster">
                    <summary>Roster ({roster.length})</summary>
                    <ul>{roster.map((player, index) => <li key={index}>
                        {renderPlayerName(selected.number, player)}
                        <span>{player.games > 0 ? points.format(player.average) + " avg" : "No games"}</span>
                    </li>)}</ul>
                </details>}
            </div>
            <div className="bls-standing-chart">
                <div className="bls-standing-chart-title"><h3>Division leaders</h3><span>Points won</span></div>
                <ol aria-label="Published division ranks">
                    {chartRows.map(row => <li key={row.number} className={leaders.includes(row) ? undefined : "bls-standing-outside-leaders"}>
                        <button className="bls-standing-row" type="button" aria-pressed={row.number === selected.number} onClick={() => {
                            setTeamNumber(row.number);
                        }}>
                            <span className="bls-standing-row-rank">#{row.place}</span>
                            <span className="bls-standing-row-team">
                                <span><TeamLogo name={row.name}/>{row.name}</span>
                                <span className="bls-standing-track" aria-hidden="true">
                                    <span style={{width: Math.max(0, row.won / maxPoints * 100) + "%"}}/>
                                </span>
                            </span>
                            <strong>{points.format(row.won)}</strong>
                        </button>
                    </li>)}
                </ol>
            </div>
        </div>
        </>}
        <details className="bls-standing-full">
            <summary>Full standings tables</summary>
            {divisions.map(({name, rows}) => <Card className="mt-3" key={name ?? ""}>
                <Card.Header as="h3" className="fs-6 fw-semibold">{divisionName(name)} standings</Card.Header>
                <Card.Body className="p-0">
                    <div className="table-responsive" tabIndex={0} role="region" aria-label={divisionName(name) + " standings table"}>
                        <Table className="mb-0 align-middle sheet-standings">
                            <thead><tr>
                                <th scope="col">Place</th><th scope="col">Team</th>
                                <th scope="col" className="text-end">W</th><th scope="col" className="text-end">L</th>
                                <th scope="col" className="text-end">Avg</th><th scope="col" className="text-end">HDCP</th>
                                <th scope="col" className="text-end">Scratch pins</th>
                                <th scope="col" className="text-end">High game</th>
                                <th scope="col" className="text-end">High series</th>
                            </tr></thead>
                            <tbody>{rows.map(row => <tr key={row.number}>
                                <td>{row.place}</td><th scope="row"><TeamLogo name={row.name}/>#{row.number} {row.name}</th>
                                <td className="text-end">{row.won}</td><td className="text-end">{row.lost}</td>
                                <td className="text-end">{row.average}</td><td className="text-end">{row.handicap}</td>
                                <td className="text-end">{row.scratchPins.toLocaleString()}</td>
                                <td className="text-end">{row.highScratchGame}</td><td className="text-end">{row.highScratchSeries}</td>
                            </tr>)}</tbody>
                        </Table>
                    </div>
                </Card.Body>
            </Card>)}
        </details>
    </section>;
}
