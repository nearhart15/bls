import {TeamLogo} from "../team-logo";
import {useCallback, useMemo} from "react";
import {Alert, Card, Spinner, Table} from "react-bootstrap";
import {Link} from "react-router";
import type {BeerLeagueData} from "../../../data/league/beer-sheet";
import {buildSandbaggerRows, sandbaggerHistoryFetcher, type SandbaggerPlayer} from "../../../data/league/sandbagger";
import {useCachedFetcher} from "../cache/data-loader";

const average = (value: number | null) => value == null ? "—" : value.toFixed(1);
const difference = (value: number) => (value > 0 ? "+" : "") + value.toFixed(1);

export function SandbaggerLeaderboard({players, current}: {players: SandbaggerPlayer[]; current: BeerLeagueData}) {
    const fetcher = useCallback(() => sandbaggerHistoryFetcher(current), [current]);
    const key = [current.league?.season, current.league?.week, current.generatedAt].join(":");
    const {data, isLoading, error} = useCachedFetcher<BeerLeagueData[]>(fetcher, "beer-sandbagger-history-v1", key);
    const rows = useMemo(() => buildSandbaggerRows(players, current, data ?? []), [players, current, data]);
    const ranked = rows.filter(row => row.difference != null).length;
    return <Card className="mt-4">
        <Card.Header className="fw-semibold">Top Sandbagger</Card.Header>
        <Card.Body>
            <p className="mb-2">Full league rankings · current season · scratch scores</p>
            <p className="small text-body-secondary mb-2">Average from game 7 onward minus the first six games. Higher means a bigger improvement. This is a fun statistic, not evidence of intentional sandbagging.</p>
            {!isLoading && !error && <p className="small mb-0" role="status">{ranked} ranked · {rows.length - ranked} unranked. At least 7 games and a verified first-six total are required; small samples can be volatile.</p>}
        </Card.Body>
        {isLoading ? <Card.Body><Spinner size="sm" className="me-2"/>Loading league score history…</Card.Body> :
            error ? <Card.Body><Alert variant="warning" className="mb-0">Archived scores could not be loaded. Rankings are unavailable; refresh to retry.</Alert></Card.Body> :
            <div className="table-responsive"><Table size="sm" className="mb-0 align-middle">
                <thead><tr><th scope="col">#</th><th scope="col">Bowler</th><th scope="col" className="text-end">Averages</th><th scope="col" className="text-end">Difference</th></tr></thead>
                <tbody>{rows.map((row, index) => {
                    const p = row.player;
                    const rank = row.difference == null ? "—" : rows.findIndex(other => other.difference === row.difference) + 1;
                    return <tr key={p.apiPlayerId}>
                        <td>{rank}</td>
                        <th scope="row"><Link className="text-decoration-none" to={"/player/" + (p.framePlayer?.id ?? p.apiPlayerId)}>{p.name}</Link>
                            <small className="d-block text-body-secondary fw-normal"><TeamLogo name={p.teamName} compact/>{p.teamName} · {p.games} games</small>
                        </th>
                        <td className="text-end text-nowrap"><small className="d-block text-body-secondary">First 6: {average(row.firstAverage)}</small>
                            <small className="d-block">Rest: {average(row.laterAverage)}</small></td>
                        <td className="text-end">{row.difference == null ? <small className="text-body-secondary">{row.reason}</small> :
                            <strong className="text-nowrap">{difference(row.difference)}{index === 0 && row.difference > 0 ? " 🏆" : ""}</strong>}</td>
                    </tr>;
                })}</tbody>
            </Table></div>}
    </Card>;
}
