import {useEffect, useMemo, useState} from "react";
import {Card, CardBody} from "react-bootstrap";
import {publishedPinfall, type PinfallEntry} from "../../../data/pinfall/pinfall-data";
import {scorePracticeFrames} from "../../../data/practice/practice-frames";

function gameScore(game: PinfallEntry["games"][number]): string {
    try { return String(scorePracticeFrames(game.frames.map(frame => frame.rolls.join(""))).score); }
    catch { return "score unavailable"; }
}

export default function PinfallHistory({playerId}: {playerId: string}) {
    const [entries, setEntries] = useState<PinfallEntry[]>([]);
    useEffect(() => {
        let active = true;
        void publishedPinfall().then(file => { if (active) setEntries(file.entries.filter(entry => entry.playerId === playerId)); }).catch(() => { if (active) setEntries([]); });
        return () => { active = false; };
    }, [playerId]);
    const summary = useMemo(() => {
        const leaves = Array<number>(10).fill(0);
        const converted = Array<number>(10).fill(0);
        let frames = 0;
        for (const entry of entries) for (const game of entry.games) for (const frame of game.frames) {
            if (!frame.standing.length) continue;
            frames++;
            for (const pin of frame.standing) leaves[pin - 1]++;
            for (const pin of frame.converted) converted[pin - 1]++;
        }
        return {leaves, converted, frames};
    }, [entries]);
    if (!entries.length) return null;
    return <Card className="bls-profile-card mb-3"><div className="bls-profile-card-head">Pin leaves · league games</div><CardBody>
        <p className="small text-body-secondary">Reviewed frame scores and pin leaves saved in BLS. League standings and opponent results still come from BinBin Data.</p>
        <div className="table-responsive"><table className="table table-sm"><thead><tr><th>Pin</th>{summary.leaves.map((_, index) => <th key={index} className="text-center">{index + 1}</th>)}</tr></thead><tbody>
            <tr><th>Left</th>{summary.leaves.map((count, index) => <td key={index} className="text-center">{count}</td>)}</tr>
            <tr><th>Hit second</th>{summary.converted.map((count, index) => <td key={index} className="text-center">{count}</td>)}</tr>
        </tbody></table></div>
        <p className="small mb-2">{summary.frames} frames with a leave across {entries.length} league night{entries.length === 1 ? "" : "s"}.</p>
        <details><summary>Game and frame details</summary>{[...entries].sort((a, b) => b.date.localeCompare(a.date)).map(entry => <div key={`${entry.leagueId}-${entry.teamId}-${entry.week}`} className="mt-3"><strong>{entry.date} · Week {entry.week}</strong>{entry.games.map((game, gameIndex) => <div key={gameIndex} className="small mt-2"><b>Game {gameIndex + 1} · {gameScore(game)}:</b> {game.frames.map((frame, frameIndex) => <details key={frameIndex} className="d-inline-block me-2 bb-pin-map"><summary>{frameIndex + 1}: {frame.rolls.join("")} · left {frame.standing.length ? frame.standing.join(",") : "—"}{frame.converted.length ? ` (${frame.converted.join(",")} hit second)` : ""}</summary>
            <div role="img" aria-label={"Standing pins: " + (frame.standing.join(", ") || "none") + ". Picked up: " + (frame.converted.join(", ") || "none")}>
                {([[7,8,9,10],[4,5,6],[2,3],[1]] as const).map(row => <div key={row[0]}>{row.map(pin =>
                    <span key={pin} data-standing={frame.standing.includes(pin)} data-picked={frame.converted.includes(pin)}>{pin}</span>)}</div>)}
            </div>
        </details>)}</div>)}</div>)}</details>
    </CardBody></Card>;
}
