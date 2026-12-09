import {useEffect, useMemo, useRef, useState, type ChangeEvent, type SyntheticEvent} from "react";
import {Link, useSearchParams} from "react-router";
import {Alert, Button, Card, CardBody, Form} from "react-bootstrap";
import {usePlayerIndexData} from "./components/player/use-player-index-data";
import {ACCEPTED_PHOTO_TYPES, MAX_PHOTO_BYTES, parsePracticeScores, savePracticeSession, type PracticeSource} from "../data/practice/practice-store";
import PracticeHistory from "./components/practice/practice-history";

const today = () => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

export default function Practice() {
    const [params, setParams] = useSearchParams();
    const source: PracticeSource = params.get("source") === "api" ? "api" : "frame";
    const playerId = params.get("player") ?? "";
    const {data: players, isLoading, error: playerError} = usePlayerIndexData(source);
    const [date, setDate] = useState(today);
    const [scores, setScores] = useState(["", "", ""]);
    const [photo, setPhoto] = useState<File | null>(null);
    const previewRef = useRef<HTMLCanvasElement>(null);
    const [message, setMessage] = useState("");
    const [saving, setSaving] = useState(false);
    const selectedPlayer = useMemo(() => players?.find(player => player.id === playerId), [players, playerId]);
    useEffect(() => {
        if (!photo || !ACCEPTED_PHOTO_TYPES.has(photo.type) || photo.size > MAX_PHOTO_BYTES) return;
        let active = true;
        void createImageBitmap(photo).then(bitmap => {
            if (active && previewRef.current) {
                const canvas = previewRef.current;
                const scale = Math.min(1, 1200 / bitmap.width, 600 / bitmap.height);
                canvas.width = Math.max(1, Math.round(bitmap.width * scale));
                canvas.height = Math.max(1, Math.round(bitmap.height * scale));
                canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            }
            bitmap.close();
        }).catch(() => { if (active) setMessage("Could not preview this photo. You can still enter scores manually."); });
        return () => { active = false; };
    }, [photo]);

    function changeSource(next: PracticeSource) { setParams({source: next}); }
    function changePlayer(next: string) { setParams({source, player: next}); }
    function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0] ?? null;
        setPhoto(file);
        setMessage(file && (!ACCEPTED_PHOTO_TYPES.has(file.type) || file.size > MAX_PHOTO_BYTES) ? "Choose a JPEG, PNG, or WebP image smaller than 8 MB." : "");
    }
    async function submit(event: SyntheticEvent<HTMLFormElement>) {
        event.preventDefault();
        const parsed = parsePracticeScores(scores);
        if (!selectedPlayer) { setMessage("Choose a player."); return; }
        if (photo && (!ACCEPTED_PHOTO_TYPES.has(photo.type) || photo.size > MAX_PHOTO_BYTES)) { setMessage("Choose a JPEG, PNG, or WebP scoreboard photo smaller than 8 MB."); return; }
        if (!parsed) { setMessage("Enter at least one whole game score from 0 to 300."); return; }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T12:00:00`))) { setMessage("Choose a valid practice date."); return; }
        setSaving(true);
        setMessage("");
        try {
            await savePracticeSession({id: crypto.randomUUID(), playerId: selectedPlayer.id, playerName: selectedPlayer.name, source, date, scores: parsed, createdAt: Date.now()});
            setScores(["", "", ""]);
            setPhoto(null);
            const input = document.getElementById("practice-photo") as HTMLInputElement | null;
            if (input) input.value = "";
            setMessage("Practice session saved. It now appears on this player page in this browser.");
        } catch { setMessage("Could not save this session. Check your browser storage and try again."); }
        finally { setSaving(false); }
    }

    return <div className="container-md bls-practice-page">
        <h1>Practice</h1>
        <p className="text-body-secondary">Take or choose a scoreboard photo to reference while entering scores, then assign the session to a player. The photo is not saved.</p>
        <Alert variant="info">Practice scores are saved only in this browser. They will not appear on other devices or for other visitors.</Alert>
        <Card className="bls-profile-card mb-4"><CardBody>
            <Form onSubmit={event => { void submit(event); }}>
                <div className="row g-3">
                    <Form.Group className="col-md-4" controlId="practice-source"><Form.Label>Player list</Form.Label><Form.Select value={source} onChange={event => { changeSource(event.target.value as PracticeSource); }}><option value="frame">BinBin Data</option><option value="api">A.B.C. Data</option></Form.Select></Form.Group>
                    <Form.Group className="col-md-8" controlId="practice-player"><Form.Label>Player</Form.Label><Form.Select required value={playerId} onChange={event => { changePlayer(event.target.value); }} disabled={isLoading || !players}><option value="">Choose a player</option>{players?.slice().sort((a, b) => a.name.localeCompare(b.name)).map(player => <option key={player.id} value={player.id}>{player.name}</option>)}</Form.Select></Form.Group>
                    <Form.Group className="col-md-4" controlId="practice-date"><Form.Label>Practice date</Form.Label><Form.Control type="date" required value={date} onChange={event => { setDate(event.target.value); }} /></Form.Group>
                    <Form.Group className="col-md-8" controlId="practice-photo"><Form.Label>Scoreboard photo (optional)</Form.Label><Form.Control type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={choosePhoto} /><Form.Text>View a JPEG, PNG, or WebP photo while entering scores. It is not saved.</Form.Text></Form.Group>
                </div>
                {photo && ACCEPTED_PHOTO_TYPES.has(photo.type) && photo.size <= MAX_PHOTO_BYTES && <canvas ref={previewRef} className="bls-practice-photo mt-3" role="img" aria-label="Selected scoreboard to reference while entering scores" />}
                <div className="mt-3"><Form.Label>Game scores</Form.Label><div className="bls-practice-scores">{scores.map((score, index) => <Form.Group key={index} controlId={`practice-score-${index}`}><Form.Label>Game {index + 1}</Form.Label><Form.Control type="number" min="0" max="300" step="1" inputMode="numeric" value={score} onChange={event => { setScores(current => current.map((item, i) => i === index ? event.target.value : item)); }} /></Form.Group>)}</div></div>
                <div className="d-flex flex-wrap gap-2 mt-3"><Button type="button" variant="outline-secondary" onClick={() => { setScores(current => [...current, ""]); }}>Add game</Button>{scores.length > 1 && <Button type="button" variant="outline-secondary" onClick={() => { setScores(current => current.slice(0, -1)); }}>Remove last game</Button>}</div>
                {Boolean(playerError) && <Alert variant="danger" className="mt-3">Could not load players. Try again later.</Alert>}
                {message && <Alert variant={message.startsWith("Practice session saved") ? "success" : "danger"} className="mt-3" role="status">{message}</Alert>}
                <div className="d-flex flex-wrap align-items-center gap-3 mt-3"><Button type="submit" disabled={saving || isLoading}>{saving ? "Saving…" : "Save practice session"}</Button>{selectedPlayer && <Link to={`/player/${encodeURIComponent(selectedPlayer.id)}`}>View {selectedPlayer.name}&apos;s player page</Link>}</div>
            </Form>
        </CardBody></Card>
        {selectedPlayer && <PracticeHistory source={source} playerId={selectedPlayer.id} playerName={selectedPlayer.name} />}
    </div>;
}
