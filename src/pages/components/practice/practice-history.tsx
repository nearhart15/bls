import "../../../sass/practice.scss";
import {useEffect, useState, type FC} from "react";
import {Link} from "react-router";
import {Button, Card, CardBody} from "react-bootstrap";
import {deletePracticeSession, listPracticeSessions, PRACTICE_CHANGED, type PracticeSession, type PracticeSource} from "../../../data/practice/practice-store";

const PlayerHistory: FC<{lastSaved?: string; source: PracticeSource; playerId: string; playerName: string}> = ({lastSaved, source, playerId, playerName}) => {
    const [sessions, setSessions] = useState<PracticeSession[]>([]);
    const [error, setError] = useState("");
    useEffect(() => {
        let active = true;
        let revision = 0;
        const refresh = () => {
            const request = ++revision;
            void listPracticeSessions(source, playerId).then(rows => {
                if (active && revision === request) { setSessions(rows); setError(""); }
            }).catch(() => {
                if (!active || revision !== request) return;
                setSessions([]);
                setError("Practice sessions could not be loaded from this browser.");
            });
        };
        refresh();
        window.addEventListener(PRACTICE_CHANGED, refresh);
        return () => { active = false; window.removeEventListener(PRACTICE_CHANGED, refresh); };
    }, [source, playerId]);

    async function remove(id: string) {
        if (!window.confirm("Delete this practice session from this browser?")) return;
        try { await deletePracticeSession(id); }
        catch { setError("The practice session could not be deleted."); }
    }

    return <Card className="bls-profile-card mb-3">
        <div className="bls-profile-card-head d-flex align-items-center justify-content-between gap-2">
            <span>Practice</span>
            <Link className="btn btn-sm btn-outline-primary" to={`/practice?source=${source}&player=${encodeURIComponent(playerId)}`}>Add session</Link>
        </div>
        <CardBody>
            {error && <p role="alert" className="text-danger">{error}</p>}
            {!error && !sessions.length && <p className="text-body-secondary mb-0">No practice sessions saved for {playerName} in this browser yet.</p>}
            <div className="d-grid gap-3">
                {sessions.map(session => <PracticeSessionCard added={session.id === lastSaved} key={session.id} session={session} onDelete={() => { void remove(session.id); }} />)}
            </div>
        </CardBody>
    </Card>;
};

const PracticeSessionCard: FC<{added: boolean; session: PracticeSession; onDelete: () => void}> = ({added, session, onDelete}) => {
    const total = session.scores.reduce((sum, score) => sum + score, 0);
    return <div data-added={added} className="bls-practice-session">
        <div className="d-flex flex-wrap justify-content-between align-items-start gap-2">
            <div><strong>Practice · {new Date(`${session.date}T12:00:00`).toLocaleDateString()}</strong><div className="small text-body-secondary">{session.scores.length} game{session.scores.length === 1 ? "" : "s"} · {total} pins · {Math.round(total / session.scores.length * 10) / 10} average</div></div>
            <Button size="sm" variant="outline-danger" onClick={onDelete}>Delete</Button>
        </div>
        <div className="d-flex flex-wrap gap-2 my-2">{session.scores.map((score, index) => <span className="badge text-bg-secondary" key={index}>Game {index + 1}: {score}</span>)}</div>
        {session.frames && <div className="bls-practice-frame-history" aria-label="Frame by frame score">{session.frames.map((frame, index) => <div key={index}><span className="small text-body-secondary">{index + 1}</span><strong>{frame.join("")}</strong></div>)}</div>}
    </div>;
};

export default function PracticeHistory(props: React.ComponentProps<typeof PlayerHistory>) {
    if (props.playerId.startsWith("api-unresolved-")) return <p>Practice history requires a unique bowler on this roster.</p>;
    return <PlayerHistory key={props.source + ":" + props.playerId} {...props}/>;
}
