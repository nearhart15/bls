import {useEffect, useMemo, useRef, useState, type ChangeEvent, type PointerEvent} from "react";
import {Alert, Button, Card, CardBody, Form} from "react-bootstrap";
import {leagueDetailsFetcher, leagueInfoListFetcher} from "../data/league/league-api";
import type {LeagueInfo} from "../data/league/league-info";
import type {LeagueDetails} from "../data/league/league-details";
import type {LeagueMatchup} from "../data/league/league-matchup";
import {deckIssue, EMPTY_DECK, entryFromDecks, pinfallKey, publishedPinfall, validatePinfallFile, type PinDeck, type PinfallEntry, type PinfallFile, type PinState} from "../data/pinfall/pinfall-data";
import {PIN_POINTS, readPinfallPhoto, suggestedRegions, type PinfallRegion} from "../data/pinfall/pinfall-photo";

interface Draft {file: File; regions: PinfallRegion[]; decks: PinDeck[][] | null; reviewedGames: boolean[]; confirmed: boolean}

function isFocusTeam(name: string | undefined): boolean {
    return /^(pins go boom!?|hookers\s*(?:&|and)\s*bowl)$/i.test(name ?? "");
}

function dateLabel(matchup: LeagueMatchup): string {
    return matchup.bowlDate?.format("MMM D, YYYY") ?? matchup.scheduledDate?.format("MMM D, YYYY") ?? "Date unavailable";
}

function drawPreview(canvas: HTMLCanvasElement, bitmap: ImageBitmap, regions: PinfallRegion[], activeGame: number): void {
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    regions.forEach((region, index) => {
        context.fillStyle = index === activeGame ? "rgba(13, 110, 253, .22)" : "rgba(255, 255, 255, .12)";
        context.strokeStyle = index === activeGame ? "#47b7ff" : "#fff";
        context.lineWidth = Math.max(2, canvas.width / 300);
        context.fillRect(region.x, region.y, region.width, region.height);
        context.strokeRect(region.x, region.y, region.width, region.height);
        context.fillStyle = "#fff";
        context.font = `bold ${Math.max(14, canvas.width / 34)}px sans-serif`;
        context.fillText(`Game ${index + 1}`, region.x + 4, region.y - 5);
    });
}

function PinDeckEditor({deck, rolls, onChange}: {deck: PinDeck; rolls: string[]; onChange: (next: PinDeck) => void}) {
    const issue = deckIssue(deck, rolls);
    return <div className={`bls-pinfall-frame ${issue ? "bls-pinfall-frame-issue" : ""}`}>
        <div className="bls-pinfall-frame-label">{rolls.join("") || "—"}</div>
        <div className="bls-pinfall-deck" role="group" aria-label={`Pin leave for frame ${rolls.join("")}`}>
            {PIN_POINTS.map(([x, y], index) => <button key={index} type="button" className={`bls-pinfall-pin bls-pinfall-pin-${deck[index]}`} style={{left: `${x / 55 * 100}%`, top: `${y / 50 * 100}%`}} aria-label={`Pin ${index + 1}: ${deck[index] === 2 ? "picked up on second ball" : deck[index] === 1 ? "left standing" : "down on first ball"}`} onClick={() => { const next = [...deck]; next[index] = ((next[index] + 1) % 3) as PinState; onChange(next); }}>{index + 1}</button>)}
        </div>
        {issue && <div className="bls-pinfall-frame-warning">{issue}</div>}
    </div>;
}

export default function PinfallInput() {
    const [leagues, setLeagues] = useState<LeagueInfo[]>([]);
    const [leagueId, setLeagueId] = useState("");
    const [details, setDetails] = useState<LeagueDetails | null>(null);
    const [teamId, setTeamId] = useState("");
    const [week, setWeek] = useState(0);
    const [playerId, setPlayerId] = useState("");
    const [drafts, setDrafts] = useState<Record<string, Draft>>({});
    const [activeGame, setActiveGame] = useState(0);
    const [message, setMessage] = useState("");
    const [busy, setBusy] = useState(false);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const bitmapRef = useRef<ImageBitmap | null>(null);
    const dragStart = useRef<{x: number; y: number} | null>(null);

    useEffect(() => {
        let active = true;
        void leagueInfoListFetcher().then(index => {
            if (!active) return;
            const choices = index.seasons.flatMap(season => season.leagues).filter(league => league.hasData() && league.teams.some(team => isFocusTeam(team.name)));
            setLeagues(choices);
            setLeagueId(choices.find(league => league.ongoing)?.id ?? choices[0]?.id ?? "");
        }).catch(() => { if (active) setMessage("Could not load BinBin leagues."); });
        return () => { active = false; };
    }, []);
    useEffect(() => {
        const selected = leagues.find(league => league.id === leagueId);
        if (!selected?.dataLoc) return;
        let active = true;
        void leagueDetailsFetcher(selected.dataLoc, selected.id).then(data => {
            if (!active) return;
            setDetails(data);
            setTeamId(data.teams.find(team => isFocusTeam(team.name))?.id ?? "");
            setWeek(0);
            setPlayerId("");
            setDrafts({});
        }).catch(() => { if (active) setMessage("Could not load this league's games."); });
        return () => { active = false; };
    }, [leagueId, leagues]);

    const team = details?.teams.find(item => item.id === teamId);
    const matchups = useMemo(() => [...(team?.matchups ?? [])].filter(matchup => !matchup.resultsUnavailable && matchup.scores?.playerScores.some(player => player.games.some(game => game.inFrames.length === 10))).sort((a, b) => b.week - a.week), [team]);
    const matchup = matchups.find(item => item.week === week);
    const players = matchup?.scores?.playerScores.filter(player => player.games.length === 3 && player.games.every(game => game.inFrames.length === 10)) ?? [];
    const player = players.find(item => item.player === playerId);
    const draft = drafts[playerId];

    useEffect(() => {
        const file = draft?.file;
        if (!file) { bitmapRef.current?.close(); bitmapRef.current = null; return; }
        let active = true;
        void createImageBitmap(file).then(bitmap => {
            if (!active || !canvasRef.current) { bitmap.close(); return; }
            bitmapRef.current?.close();
            bitmapRef.current = bitmap;
            canvasRef.current.width = bitmap.width;
            canvasRef.current.height = bitmap.height;
            setDrafts(current => {
                const item = current[playerId];
                return item && item.regions.length === 0 ? {...current, [playerId]: {...item, regions: suggestedRegions(bitmap.width, bitmap.height)}} : current;
            });
        }).catch(() => { if (active) setMessage("Could not open this photo. Use JPEG, PNG, or WebP."); });
        return () => { active = false; bitmapRef.current?.close(); bitmapRef.current = null; };
    }, [draft?.file, playerId]);
    useEffect(() => {
        if (canvasRef.current && bitmapRef.current && draft) drawPreview(canvasRef.current, bitmapRef.current, draft.regions, activeGame);
    }, [draft, activeGame]);

    function updateDraft(next: Draft) { setDrafts(current => ({...current, [playerId]: next})); }
    function selectPhoto(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        if (!file || !playerId) return;
        if (!file.type.startsWith("image/") || file.size > 20 * 1024 * 1024) { setMessage("Choose an image smaller than 20 MB."); return; }
        if (!draft && Object.keys(drafts).length >= 4) { setMessage("This entry accepts up to four bowlers."); return; }
        updateDraft({file, regions: [], decks: null, reviewedGames: [false, false, false], confirmed: false});
        setMessage("");
        event.target.value = "";
    }
    function point(event: PointerEvent<HTMLCanvasElement>) {
        const canvas = event.currentTarget, bounds = canvas.getBoundingClientRect();
        return {x: Math.max(0, Math.min(canvas.width, (event.clientX - bounds.left) * canvas.width / bounds.width)), y: Math.max(0, Math.min(canvas.height, (event.clientY - bounds.top) * canvas.height / bounds.height))};
    }
    function startDrag(event: PointerEvent<HTMLCanvasElement>) {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        dragStart.current = point(event);
    }
    function finishDrag(event: PointerEvent<HTMLCanvasElement>) {
        const start = dragStart.current;
        dragStart.current = null;
        if (!start || !draft) return;
        const end = point(event);
        const region = {x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y)};
        if (region.width < 100 || region.height < 8) return;
        updateDraft({...draft, regions: draft.regions.map((old, index) => index === activeGame ? region : old), decks: null, reviewedGames: [false, false, false], confirmed: false});
    }
    function readPhoto() {
        if (!draft || !bitmapRef.current) return;
        try {
            const decks = readPinfallPhoto(bitmapRef.current, draft.regions);
            if (player) player.games.forEach((game, gameIndex) => { game.inFrames.forEach((rolls, frameIndex) => {
                if (rolls[0] === "X") decks[gameIndex][frameIndex] = EMPTY_DECK();
            }); });
            updateDraft({...draft, decks, reviewedGames: [false, false, false], confirmed: false});
            setMessage("Pin diagrams read. Review each frame; outlined pins were left standing and green pins were picked up on the second ball.");
        } catch (error) { setMessage(error instanceof Error ? error.message : "Could not read the pin diagrams."); }
    }
    function changeDeck(game: number, frame: number, next: PinDeck) {
        if (!draft?.decks) return;
        const decks = draft.decks.map((row, rowIndex) => rowIndex === game ? row.map((value, column) => column === frame ? next : value) : row);
        updateDraft({...draft, decks, reviewedGames: draft.reviewedGames.map((value, index) => index === game ? false : value), confirmed: false});
    }
    function confirmPlayer() {
        if (!draft?.decks || !player || !details || !team || !matchup) return;
        if (!draft.reviewedGames.every(Boolean)) { setMessage("Review and mark all three games before confirming this bowler."); return; }
        try {
            entryFromDecks({leagueId: details.id!, teamId: team.id!, week: matchup.week, date: matchup.bowlDate?.format("YYYY-MM-DD") ?? matchup.scheduledDate?.format("YYYY-MM-DD") ?? "", playerId, playerName: team.roster.find(item => item.id === playerId)?.name ?? playerId}, player, draft.decks);
            updateDraft({...draft, confirmed: true});
            setMessage("Bowler confirmed. Select another bowler, or download the reviewed data.");
        } catch (error) { setMessage(error instanceof Error ? error.message : "Check the pin diagrams."); }
    }
    async function downloadData() {
        if (!details || !team || !matchup) return;
        setBusy(true);
        try {
            const entries: PinfallEntry[] = Object.entries(drafts).filter(([, item]) => item.confirmed).map(([id, item]) => {
                const matched = players.find(row => row.player === id);
                if (!matched || !item.decks) throw new Error(`Recheck ${id} before exporting.`);
                return entryFromDecks({leagueId: details.id!, teamId: team.id!, week: matchup.week, date: matchup.bowlDate?.format("YYYY-MM-DD") ?? matchup.scheduledDate?.format("YYYY-MM-DD") ?? "", playerId: id, playerName: team.roster.find(row => row.id === id)?.name ?? id}, matched, item.decks);
            });
            if (!entries.length) throw new Error("Confirm at least one bowler first.");
            const published = await publishedPinfall();
            const replacement = new Set(entries.map(pinfallKey));
            const file: PinfallFile = {version: 1, entries: [...published.entries.filter(entry => !replacement.has(pinfallKey(entry))), ...entries].sort((a, b) => a.date.localeCompare(b.date) || a.teamId.localeCompare(b.teamId) || a.playerId.localeCompare(b.playerId))};
            validatePinfallFile(file);
            const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2) + "\n"], {type: "application/json"}));
            const link = document.createElement("a");
            link.href = url;
            link.download = "pinfall-leaves.json";
            link.click();
            window.setTimeout(() => { URL.revokeObjectURL(url); }, 60_000);
            setMessage("Downloaded pinfall-leaves.json. Send it to the site maintainer to publish in BLS; photos were not included.");
        } catch (error) { setMessage(error instanceof Error ? error.message : "Could not export pin leaves."); }
        finally { setBusy(false); }
    }

    return <div className="container-md bls-pinfall-page">
        <h1>Pinfall Data Input</h1>
        <p>Enrich BinBin league games with the pins left after each first ball. BinBin scores and opponent results remain the official record.</p>
        <Alert variant="info">Images stay on this device while you work and are never included in the exported file. After reviewing, download the data file for publication in BLS.</Alert>
        <Card className="bls-profile-card mb-4"><CardBody>
            <div className="row g-3">
                <Form.Group className="col-md-6"><Form.Label>League</Form.Label><Form.Select value={leagueId} onChange={event => { setDetails(null); setLeagueId(event.target.value); setTeamId(""); setWeek(0); setPlayerId(""); setDrafts({}); }}>{leagues.map(league => <option value={league.id} key={league.id}>{league.name}</option>)}</Form.Select></Form.Group>
                <Form.Group className="col-md-6"><Form.Label>Team</Form.Label><Form.Select value={teamId} onChange={event => { setTeamId(event.target.value); setWeek(0); setPlayerId(""); setDrafts({}); }}><option value="">Choose a team</option>{details?.teams.filter(item => isFocusTeam(item.name)).map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</Form.Select></Form.Group>
                <Form.Group className="col-md-6"><Form.Label>League night</Form.Label><Form.Select value={week} onChange={event => { setWeek(Number(event.target.value)); setPlayerId(""); setDrafts({}); }}><option value={0}>Choose a night</option>{matchups.map(item => <option value={item.week} key={item.week}>Week {item.week} · {dateLabel(item)}{item.opponent?.teamId ? ` · vs ${details?.otherTeams.find(other => other.id === item.opponent?.teamId)?.name ?? "opponent"}` : ""}</option>)}</Form.Select></Form.Group>
                <Form.Group className="col-md-6"><Form.Label>Bowler</Form.Label><Form.Select value={playerId} onChange={event => { setPlayerId(event.target.value); setActiveGame(0); }}><option value="">Choose a bowler</option>{players.map(item => <option value={item.player} key={item.player}>{team?.roster.find(row => row.id === item.player)?.name ?? item.player}{drafts[item.player ?? ""]?.confirmed ? " ✓" : ""}</option>)}</Form.Select></Form.Group>
            </div>
            {player && <div className="mt-4"><Form.Group><Form.Label>Scorecard image for {team?.roster.find(item => item.id === playerId)?.name ?? playerId}</Form.Label><Form.Control type="file" accept="image/*" onChange={selectPhoto} /><Form.Text>One image shows this bowler’s three games. Up to four bowlers can be added for the selected night.</Form.Text></Form.Group></div>}
            {draft && player && <div className="mt-4"><h2 className="h5">{draft.file.name}</h2><p className="small">The three boxes should cover only the pin diagrams across frames 1–10. Select a game below, then drag its box on the photo if it needs adjusting.</p>
                <div className="d-flex gap-2 mb-2">{[0, 1, 2].map(game => <Button type="button" size="sm" key={game} variant={game === activeGame ? "primary" : "outline-primary"} onClick={() => { setActiveGame(game); }}>Game {game + 1}</Button>)}</div>
                <canvas ref={canvasRef} className="bls-pinfall-photo" role="img" aria-label="Scorecard image with adjustable game pin-diagram rows" onPointerDown={startDrag} onPointerUp={finishDrag} onPointerCancel={finishDrag} />
                <div className="mt-2"><Button type="button" variant="outline-primary" onClick={readPhoto}>Read pin diagrams</Button></div>
                {draft.decks && <div className="mt-4"><p className="small">Tap a pin to cycle through down on first ball, outlined and left standing, then green and hit on the second ball. Each frame must match BinBin’s recorded rolls.</p>
                    <h3 className="h6">Game {activeGame + 1} · {player.games[activeGame].scratchScore} pins</h3>
                    <div className="bls-pinfall-frames">{player.games[activeGame].inFrames.map((rolls, frame) => <div key={frame}><div className="small fw-semibold">Frame {frame + 1}</div><PinDeckEditor deck={draft.decks![activeGame][frame]} rolls={rolls} onChange={next => { changeDeck(activeGame, frame, next); }} /></div>)}</div>
                    <div className="d-flex flex-wrap gap-2 mt-3"><Button type="button" variant="outline-primary" disabled={draft.reviewedGames[activeGame] || player.games[activeGame].inFrames.some((rolls, frame) => deckIssue(draft.decks![activeGame][frame], rolls))} onClick={() => { updateDraft({...draft, reviewedGames: draft.reviewedGames.map((value, index) => index === activeGame ? true : value)}); }}>{draft.reviewedGames[activeGame] ? "Game reviewed" : `Mark game ${activeGame + 1} reviewed`}</Button>
                    <Button type="button" onClick={confirmPlayer} disabled={draft.confirmed || !draft.reviewedGames.every(Boolean)}>{draft.confirmed ? "Bowler confirmed" : "Confirm this bowler"}</Button></div>
                </div>}
            </div>}
            {message && <Alert variant={message.startsWith("Downloaded") || message.startsWith("Bowler confirmed") ? "success" : "info"} className="mt-3" role="status">{message}</Alert>}
            {Object.values(drafts).some(item => item.confirmed) && <div className="mt-4"><p>{Object.values(drafts).filter(item => item.confirmed).length} of up to 4 bowlers confirmed.</p><Button type="button" disabled={busy} onClick={() => { void downloadData(); }}>{busy ? "Preparing…" : "Download reviewed data"}</Button></div>}
        </CardBody></Card>
    </div>;
}
