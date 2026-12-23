import '../sass/night.scss';
import {canonicalPlayerId} from "../data/player/api-identity";
import {useDataSource} from "./components/data-source";
import {useMyPlayer} from "./components/my-player";
import {useEffect, useMemo, useRef, useState, type ChangeEvent, type PointerEvent, type SyntheticEvent} from "react";
import {useSearchParams} from "react-router";
import {Alert, Button, Card, CardBody, Form} from "react-bootstrap";
import {usePlayerIndexData} from "./components/player/use-player-index-data";
import {ACCEPTED_PHOTO_TYPES, MAX_PHOTO_BYTES, savePracticeSession, type PracticeSource} from "../data/practice/practice-store";
import {playAccent} from "./components/motion";
import {practicePreview,scorePracticeFrames} from "../data/practice/practice-frames";
import type {PhotoSelection} from "../data/practice/practice-photo-ocr";
import PracticeHistory from "./components/practice/practice-history";

const today = () => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

function drawPhoto(canvas: HTMLCanvasElement, bitmap: ImageBitmap, selection: PhotoSelection | null): void {
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    if (selection) {
        context.fillStyle = "rgba(13, 110, 253, .2)";
        context.fillRect(selection.x, selection.y, selection.width, selection.height);
        context.strokeStyle = "#fff";
        context.lineWidth = 3;
        context.strokeRect(selection.x, selection.y, selection.width, selection.height);
    }
}

export default function Practice() {
    const [params, setParams] = useSearchParams();
    const {source: activeSource} = useDataSource();
    const source: PracticeSource = params.has("source") ? (params.get("source") === "api" ? "api" : "frame") : activeSource;
    const preferred = useMyPlayer(source);
    const {data: players, isLoading, error: playerError} = usePlayerIndexData(source);
    const requested = params.get("player") ?? preferred?.playerId ?? "";
    const playerId = source === "api" ? canonicalPlayerId(requested) : requested;
    const [date, setDate] = useState(today);
    const [playerQuery,searchPlayers]=useState("");
    const [method, setMethod] = useState<"frames" | "photo">("frames");
    const [focusFrame,focus]=useState(0); const [frameMarks, setFrameMarks] = useState(() => Array<string>(10).fill(""));
    const [photo, setPhoto] = useState<File | null>(null);
    const previewRef = useRef<HTMLCanvasElement>(null);
    const bitmapRef = useRef<ImageBitmap | null>(null);
    const selectionStart = useRef<{x: number; y: number} | null>(null);
    const [selection, setSelection] = useState<PhotoSelection | null>(null);
    const [reading, setReading] = useState(false);
    const [readProgress, setReadProgress] = useState(0);
    const [message, setMessage] = useState("");
    const [lastSaved, setLastSaved] = useState("");
    const [committed, setCommitted] = useState<string[]>([]);
    const readId = useRef(0);
    function commitFrame(index: number, input: HTMLElement) {
        const value = frameMarks[index];
        if (!value.trim()) return;
        try {
            // Isolate this frame in an otherwise legal game, including the tenth's fill rules.
            scorePracticeFrames(Array.from({length: 10}, (_, i) => i === index ? value : "--"));
            playAccent(input.parentElement?.querySelector(".bb-confirm") ?? null);
            setCommitted(previous => Object.assign([...previous], {[index]: value}));
        } catch {
            setCommitted(previous => Object.assign([...previous], {[index]: "invalid"}));
        }
    }
    const [saving, setSaving] = useState(false);
    const selectedPlayer = useMemo(() => players?.find(player => player.id === playerId), [players, playerId]);
    const preview=practicePreview(frameMarks);
    const frameResult = useMemo(() => {
        if (frameMarks.some(mark => !mark.trim())) return null;
        try { return scorePracticeFrames(frameMarks); }
        catch { return null; }
    }, [frameMarks]);
    useEffect(() => {
        if (method !== "photo" || !photo || !ACCEPTED_PHOTO_TYPES.has(photo.type) || photo.size > MAX_PHOTO_BYTES) return;
        let active = true;
        void createImageBitmap(photo).then(bitmap => {
            if (active && previewRef.current) {
                const canvas = previewRef.current;
                const scale = Math.min(1, 1200 / bitmap.width, 800 / bitmap.height);
                canvas.width = Math.max(1, Math.round(bitmap.width * scale));
                canvas.height = Math.max(1, Math.round(bitmap.height * scale));
                bitmapRef.current = bitmap;
                drawPhoto(canvas, bitmap, null);
            } else {
                bitmap.close();
            }
        }).catch(() => { if (active) setMessage("Could not read this photo format. Try a JPEG or PNG, or enter frames manually."); });
        return () => { active = false; bitmapRef.current?.close(); bitmapRef.current = null; };
    }, [photo, method]);
    useEffect(() => {
        if (previewRef.current && bitmapRef.current) drawPhoto(previewRef.current, bitmapRef.current, selection);
    }, [selection]);

    function pointOnPhoto(event: PointerEvent<HTMLCanvasElement>) {
        const canvas = event.currentTarget;
        const bounds = canvas.getBoundingClientRect();
        return {x: Math.max(0, Math.min(canvas.width, (event.clientX - bounds.left) * canvas.width / bounds.width)), y: Math.max(0, Math.min(canvas.height, (event.clientY - bounds.top) * canvas.height / bounds.height))};
    }
    function startSelection(event: PointerEvent<HTMLCanvasElement>) {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        selectionStart.current = pointOnPhoto(event);
        setSelection(null);
    }
    function moveSelection(event: PointerEvent<HTMLCanvasElement>) {
        if (!selectionStart.current) return;
        event.preventDefault();
        const start = selectionStart.current;
        const end = pointOnPhoto(event);
        setSelection({x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y)});
    }
    function endSelection(event: PointerEvent<HTMLCanvasElement>) {
        moveSelection(event);
        selectionStart.current = null;
    }

    async function readSelection() {
        const bitmap = bitmapRef.current;
        const canvas = previewRef.current;
        if (!bitmap || !canvas || !selection || selection.width < 100 || selection.height < 15) { setMessage("Drag across the ten frame marks on one player's row first."); return; }
        const request = ++readId.current;
        setReading(true);
        setReadProgress(0);
        setMessage("");
        try {
            const {readPhotoFrameRow} = await import("../data/practice/practice-photo-ocr");
            const marks = await readPhotoFrameRow(bitmap, canvas.width, canvas.height, selection, progress => { if (request === readId.current) setReadProgress(progress); });
            if (request !== readId.current) return;
            setCommitted([]);
            setFrameMarks(marks);
            setMessage("Review all ten frame marks below and correct any OCR mistakes before saving.");
        } catch { if (request === readId.current) setMessage("Could not read this line. Select the frame marks more closely or enter them manually."); }
        finally { if (request === readId.current) setReading(false); }
    }

    function changeSource(next: PracticeSource) { setParams({source: next}); }
    function changePlayer(next: string) { searchPlayers("");setParams({source, player: next}); }
    function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0] ?? null;
        readId.current++;
        setReading(false);
        setCommitted([]);
        setPhoto(file);
        setSelection(null);
        setFrameMarks(Array<string>(10).fill(""));
        setMessage(file && (!ACCEPTED_PHOTO_TYPES.has(file.type) || file.size > MAX_PHOTO_BYTES) ? "Choose a supported photo smaller than 20 MB." : "");
    }
    async function submit(event: SyntheticEvent<HTMLFormElement>) {
        event.preventDefault();
        if (playerId.startsWith("api-unresolved-")) { setMessage("Choose a uniquely identified bowler before saving."); return; }
        if (!selectedPlayer) { setMessage("Choose a player from this roster."); return; }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T12:00:00`))) { setMessage("Choose a valid practice date."); return; }
        let result;
        try { result = scorePracticeFrames(frameMarks); }
        catch (error) { setMessage(error instanceof Error ? error.message : "Check all ten frames."); return; }
        setSaving(true);
        setMessage("");
        try {
            const id = crypto.randomUUID();
            await savePracticeSession({id, playerId: selectedPlayer.id, playerName: selectedPlayer.name, source, date, scores: [result.score], frames: result.frames, createdAt: Date.now()});
            setLastSaved(id);
            setCommitted([]);
            setFrameMarks(Array<string>(10).fill(""));
            setSelection(null);
            setMessage("Practice game saved in this browser. See your practice history below.");
        } catch { setMessage("Could not save this session. Check your browser storage and try again."); }
        finally { setSaving(false); }
    }

    return <div className="container-md bls-practice-page">
        <h1>Practice</h1>
        <p className="text-body-secondary">Add one game at a time. Enter all ten frames or choose a scoreboard photo to read its scores.</p>
        <Alert variant="info">Practice games are saved only in this browser. They will not appear on other devices or for other visitors.</Alert>
        <Card className="bls-profile-card mb-4"><CardBody>
            <Form onSubmit={event => { void submit(event); }}>
                <div className="row g-3">
                    <Form.Group className="col-sm-6 col-xl-3" controlId="practice-source"><Form.Label>Player list</Form.Label><Form.Select value={source} onChange={event => { changeSource(event.target.value as PracticeSource); }}><option value="frame">BinBin Data</option><option value="api">A.B.C. Data</option></Form.Select></Form.Group>
                    <div className="col-sm-6 col-xl-3"><label htmlFor="practice-search">Find player</label><input type="search" id="practice-search" className="form-control" value={playerQuery} placeholder="Name or team" onChange={e=>{searchPlayers(e.target.value);}}/></div><Form.Group className="col-sm-6 col-xl-3" controlId="practice-player"><Form.Label>Player</Form.Label><Form.Select required value={playerId} onChange={event => { changePlayer(event.target.value); }} disabled={isLoading || !players}><option value="">Choose a player</option>{players?.filter(player=>playerId===player.id||(player.name+" "+(player.appearanceSlices[0]?.teamName??"")).toLowerCase().includes(playerQuery.trim().toLowerCase())).sort((a, b) => a.name.localeCompare(b.name)).map(player => <option key={player.id} value={player.id} disabled={player.id.startsWith("api-unresolved-")}>{player.name}{source === "api" ? " · " + (player.appearanceSlices[0]?.teamName ?? "Substitutes") : ""}</option>)}</Form.Select></Form.Group>
                    <Form.Group className="col-sm-6 col-xl-3" controlId="practice-date"><Form.Label>Practice date</Form.Label><Form.Control type="date" required value={date} onChange={event => { setDate(event.target.value); }} /></Form.Group>
                </div>
                <fieldset className="mt-4"><legend className="h6">Add this game</legend><div className="d-flex flex-wrap gap-2">
                    <Button type="button" variant={method === "frames" ? "primary" : "outline-primary"} aria-pressed={method === "frames"} onClick={() => { readId.current++; setReading(false); setSelection(null); setMethod("frames"); setMessage(""); }}>Enter frames manually</Button>
                    <Button type="button" variant={method === "photo" ? "primary" : "outline-primary"} aria-pressed={method === "photo"} onClick={() => { setMethod("photo"); setMessage(""); }}>Choose scoreboard photo</Button>
                </div></fieldset>
                {method === "photo" && <div className="mt-3"><Form.Group controlId="practice-photo"><Form.Label>Scoreboard photo</Form.Label><Form.Control type="file" accept="image/*" onChange={choosePhoto} /><Form.Text>Choose a photo from your phone’s library. The photo is not saved.</Form.Text></Form.Group>
                    {photo && ACCEPTED_PHOTO_TYPES.has(photo.type) && photo.size <= MAX_PHOTO_BYTES && <>
                        <p className="small mt-3 mb-2">Drag across the ten frame marks on one player’s line, from frame 1 through frame 10. Keep the running totals below the marks outside the box. Select another line after saving to add another player from this photo.</p>
                        <canvas data-reading={reading} ref={previewRef} className="bls-practice-photo bls-practice-select-photo" role="img" aria-label="Scoreboard photo; drag across one player's ten frame marks" onPointerDown={startSelection} onPointerMove={moveSelection} onPointerUp={endSelection} onPointerCancel={endSelection} />
                        <div className="mt-2"><Button type="button" variant="outline-primary" disabled={!selection || reading} onClick={() => { void readSelection(); }}>{reading ? `Reading frame ${readProgress} of 10…` : "Read selected line"}</Button></div>
                    </>}
                </div>}
                <div className="mt-3">
                    <p className="small text-body-secondary mb-2">{method === "photo" ? "Review and correct every frame read from the photo before saving. " : ""}Use X for a strike, / for a spare, - for a miss, and digits for pins. Example: X, 9/, 72. Enter bonus balls in frame 10.</p>
                    <div className="night-nav"><b>Frame {focusFrame+1}</b>{['X','9/','8/','--',''].map(v=><button type="button" key={v} onClick={()=>{setFrameMarks(prev=>prev.map((m,i)=>i===focusFrame?v:m));setCommitted(prev=>Object.assign([...prev],{[focusFrame]:''}));document.getElementById('practice-frame-'+focusFrame)?.focus()}}>{v||'Clear'}</button>)}</div><div className="bls-practice-frames">{frameMarks.map((mark, index) => <Form.Group key={index} className="position-relative" controlId={`practice-frame-${index}`}><Form.Label>Frame <span>{index + 1}</span></Form.Label><Form.Control type="text" autoCapitalize="characters" autoComplete="off" maxLength={index === 9 ? 6 : 4} onFocus={()=>{ focus(index); }} value={mark}
                        onBlur={event => { commitFrame(index, event.currentTarget); }}
                        isValid={Boolean(mark && committed[index] === mark)} isInvalid={committed[index] === "invalid"}
                        onChange={event => {
                            setCommitted(previous => Object.assign([...previous], {[index]: ""}));
                            setFrameMarks(current => current.map((item, i) => i === index ? event.target.value.toUpperCase() : item)); }} />
                        <span className="bb-confirm" aria-hidden="true"/>
                        {committed[index] === "invalid" && <small className="text-danger">Frame {index+1} · {index===9?"Include bonus rolls after a strike or spare.":/^[1-9]/.test(mark)?"After a "+mark[0]+", enter / for a spare or - for a miss.":"Use X for a strike or two rolls, such as 9/ or 8-."}</small>}
                    </Form.Group>)}</div>
                    {!frameResult && <p aria-live="polite">Running score · {preview.score} through {preview.settled} {preview.settled===1?"frame":"frames"}{preview.pending>0 && " · Waiting for bonus rolls"}</p>}
                    {frameResult && <p className="mt-3 mb-0 fw-semibold" aria-live="polite">Game score: {frameResult.score} <meter min="0" max="300" value={frameResult.score} aria-label="Practice score out of 300"/></p>}
                </div>
                {Boolean(playerError) && <Alert variant="danger" className="mt-3">Could not load players. Try again later.</Alert>}
                {message && <Alert variant={message.startsWith("Practice game saved") ? "success" : message.startsWith("Review all") ? "info" : "danger"} className="mt-3" role="status">{message.startsWith("Practice game saved") && <span aria-hidden="true">✓ </span>}{message}</Alert>}
                <div className="d-flex flex-wrap align-items-center gap-3 mt-3"><small>Saved only in this browser.</small>
                {(!selectedPlayer||playerId.startsWith("api-unresolved-"))&&<span role="status">Choose a uniquely identified player.</span>}
                {!frameResult&&<button type="button" className="btn btn-link" onClick={()=>{document.getElementById("practice-frame-"+(preview.settled+preview.pending))?.focus();}}>Go to first unfinished frame</button>}
                <Button type="submit" disabled={saving || reading || isLoading||!selectedPlayer||!frameResult||playerId.startsWith("api-unresolved-")}>{saving ? "Saving…" : "Save game"}</Button>{selectedPlayer && <button type="button" className="btn btn-link" onClick={() => { document.getElementById("practice-history")?.scrollIntoView(); }}>View {selectedPlayer.name}&apos;s practice history</button>}</div>
            </Form>
        </CardBody></Card>
        {selectedPlayer && <div id="practice-history"><PracticeHistory lastSaved={lastSaved} source={source} playerId={selectedPlayer.id} playerName={selectedPlayer.name} /></div>}
    </div>;
}
