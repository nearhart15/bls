import '../sass/night.scss';
import { useMyPlayer } from "./components/my-player";
import "../sass/pinfall.scss";
import { useEffect,useMemo,useRef,useState,type ChangeEvent,type PointerEvent,type SyntheticEvent } from "react";
import { Alert,Button,Card,CardBody,Form } from "react-bootstrap";
import { leagueDetailsFetcher,leagueInfoListFetcher } from "../data/league/league-api";
import type { LeagueInfo } from "../data/league/league-info";
import type { LeagueDetails } from "../data/league/league-details";
import type { LeagueMatchup } from "../data/league/league-matchup";
import { deckIssue,entryFromDecks,FIRST_PINFALL_LEAGUE_ID,pinfallKey,pinfallLeagueIsOnOrAfter,pinfallNightIsOpen,publishedPinfall,type PinDeck } from "../data/pinfall/pinfall-data";
import { savePinfallEntries,verifyPinfallToken } from "../data/pinfall/pinfall-github";
import { suggestedRegions } from "../data/pinfall/pinfall-photo";

import { drawPreview,PinDeckEditor } from "./pinfall-editor";
import {photoDecks, photoMarks, confirmedEntries, type Draft,playerFromMarks,downloadEntries,importDrafts } from "./pinfall-draft";

function isFocusTeam(name: string | undefined): boolean {
    return /^(pins go boom!?|hookers\s*(?:&|and)\s*bowl)$/i.test(name ?? "");
}

function dateLabel(matchup: LeagueMatchup): string {
    return matchup.bowlDate?.format("MMM D, YYYY") ?? matchup.scheduledDate?.format("MMM D, YYYY") ?? "Date unavailable";
}

function PinfallInputForm({token}: {token?: string}) {
    const [leagues, setLeagues] = useState<LeagueInfo[]>([]);
    const [leagueStatus, setLeagueStatus] = useState<"loading" | "ready" | "error">("loading");
    const [leagueId, setLeagueId] = useState("");
    const [details, setDetails] = useState<LeagueDetails | null>(null);
    const [teamId, setTeamId] = useState("");
    const [week, setWeek] = useState(0);
    const preferred = useMyPlayer("frame");
    const [manualId, setPlayerId] = useState<string>();
    const [drafts, setDrafts] = useState<Record<string, Draft>>({});
    const [activeGame, setActiveGame] = useState(0);
    const [message, setMessage] = useState("");
    const [busy, setBusy] = useState(false);
    const [savedKeys, setSavedKeys] = useState<Set<string>>(new Set());
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [preview, setPreview] = useState<ImageBitmap>();
    const bitmapRef = useRef<ImageBitmap | null>(null);
    const dragStart = useRef<{x: number; y: number} | null>(null);

    useEffect(() => {
        let active = true;
        void leagueInfoListFetcher().then(index => {
            if (!active) return;
            const choices = eligibleLeagues(index);
            setLeagues(choices);
            setLeagueStatus("ready");
            setLeagueId(choices.find(league => league.ongoing)?.id ?? choices[0]?.id ?? "");
        }).catch(() => { if (active) { setLeagueStatus("error"); setMessage("Could not load BinBin leagues."); } });
        return () => { active = false; };
    }, []);
    useEffect(() => {
        let active = true;
        void publishedPinfall().then(file => { if (active) setSavedKeys(current => new Set([...current, ...file.entries.map(pinfallKey)])); }).catch(() => { if (active) setMessage("Could not check previously saved pinfall entries. Saving will still check GitHub before writing."); });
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
    const matchups = useMemo(() => [...(team?.matchups ?? [])].filter(matchup => pinfallNightIsOpen(matchup.bowlDate?.format("YYYY-MM-DD") ?? matchup.scheduledDate?.format("YYYY-MM-DD") ?? "")).sort((a, b) => a.week - b.week), [team]);
    const matchup = matchups.find(item => item.week === week);
    const scoredPlayers = matchup?.scores?.playerScores.filter(player => player.games.length === 3 && player.games.every(game => game.inFrames.length === 10)) ?? [];
    const playerChoices = team?.roster.filter(item => item.id && !savedKeys.has(pinfallKey({leagueId: details?.id ?? "", teamId: team.id ?? "", week, playerId: item.id}))) ?? [];
    const playerId = manualId ?? playerChoices.find(item => item.id === preferred?.playerId)?.id ?? "";
    const draft = drafts[playerId];
    const issueList = useRef<HTMLDivElement>(null);
    const lastIssue = useRef(-1);
    function nextIssue() {
        const issues = issueList.current?.querySelectorAll<HTMLElement>(".bls-pinfall-frame-issue");
        if (!issues?.length) return;
        lastIssue.current = (lastIssue.current + 1) % issues.length;
        const issue = issues[lastIssue.current];
        issue.focus();
    }
    const recordedPlayer = scoredPlayers.find(item => item.player === playerId);
    const player = recordedPlayer ?? (playerId && playerChoices.some(item => item.id === playerId) ? playerFromMarks(playerId, draft) : undefined);

    useEffect(() => {
        const file = draft?.file;
        if (!file) { bitmapRef.current?.close(); bitmapRef.current = null; return; }
        let active = true;
        void createImageBitmap(file).then(bitmap => {
            if (!active || !canvasRef.current) { bitmap.close(); return; }
            bitmapRef.current?.close();
            bitmapRef.current = bitmap;
            setPreview(bitmap);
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
        if (canvasRef.current && preview && bitmapRef.current === preview && draft) drawPreview(canvasRef.current, preview, draft.regions, activeGame);
    }, [draft, activeGame, preview]);

    function updateDraft(next: Draft) { setDrafts(current => ({...current, [playerId]: next})); }
    function selectPhoto(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        if (!file || !playerId) return;
        if (!file.type.startsWith("image/") || file.size > 20 * 1024 * 1024) { setMessage("Choose an image smaller than 20 MB."); return; }
        if (!draft && Object.keys(drafts).length >= 4) { setMessage("This entry accepts up to four bowlers."); return; }
        updateDraft({file, regions: [], decks: null, marks: recordedPlayer?.games.map(game => game.inFrames.map(frame => frame.map(mark => mark === "10" ? "X" : mark).join(""))) ?? Array.from({length: 3}, () => Array<string>(10).fill("")), reviewedGames: [false, false, false], confirmed: false});
        setMessage("");
        event.target.value = "";
    }
    function point(event: PointerEvent<HTMLCanvasElement>) {
        const canvas = event.currentTarget, bounds = canvas.getBoundingClientRect();
        return {x: Math.max(0, Math.min(canvas.width, (event.clientX - bounds.left) * canvas.width / bounds.width)), y: Math.max(0, Math.min(canvas.height, (event.clientY - bounds.top) * canvas.height / bounds.height))};
    }
    function startDrag(event: PointerEvent<HTMLCanvasElement>) {
        if (busy) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        dragStart.current = point(event);
    }
    function finishDrag(event: PointerEvent<HTMLCanvasElement>) {
        const start = dragStart.current;
        dragStart.current = null;
        if (busy || !start || !draft) return;
        const end = point(event);
        const region = {x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y)};
        if (region.width < 100 || region.height < 8) return;
        updateDraft({...draft, regions: draft.regions.map((old, index) => index === activeGame ? region : old), decks: null, reviewedGames: [false, false, false], confirmed: false});
    }
    async function readPhoto() {
        if (!draft || !bitmapRef.current) return;
        try {
            const bitmap = bitmapRef.current;
            const decks = photoDecks(bitmap, draft, player);
            updateDraft({...draft, decks, reviewedGames: [false, false, false], confirmed: false});
            if (recordedPlayer) {
                setMessage("Pin diagrams read. Review each frame; outlined pins were left standing and green pins were picked up on the second ball.");
                return;
            }
            setBusy(true);
            setMessage("Reading frame scores from the photo. This may take a minute.");
            try {
                const marks = await photoMarks(bitmap, draft, game => {
                    if (bitmapRef.current === bitmap) setMessage("Reading game " + game + " of 3…");
                });
                if (bitmapRef.current !== bitmap) return;
                updateDraft({...draft, decks, marks, reviewedGames: [false, false, false], confirmed: false});
                setMessage("Pin diagrams and frame scores read. Correct every frame against the photo before confirming.");
            } catch {
                if (bitmapRef.current !== bitmap) return;
                setMessage("Pin diagrams were read, but frame scores could not be read. Enter the frame marks below.");
            } finally { setBusy(false); }
        } catch (error) { setMessage(error instanceof Error ? error.message : "Could not read the pin diagrams."); }
    }
    function changeDeck(game: number, frame: number, next: PinDeck) {
        if (busy || !draft?.decks) return;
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
    async function importData(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file || !details?.id || !team?.id || !matchup || !token) return;
        setBusy(true);
        try {
            const {next, entries} = await importDrafts(file, drafts, details.id, team.id, week, matchup, playerChoices, scoredPlayers);
            setDrafts(next);
            setPlayerId(entries[0].playerId);
            setActiveGame(0);
            setMessage("Imported " + entries.length + " bowler(s). Review each game and confirm each bowler before publishing.");
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Could not read the selected file.");
        } finally { setBusy(false); }
    }
    async function saveData() {
        if (busy || !details?.id || !team || !matchup) return;
        setBusy(true);
        try {
            const entries = confirmedEntries(drafts, scoredPlayers, details.id, team, matchup);
            if (!token) {
                downloadEntries(entries);
                setMessage("Downloaded the confirmed scores. Give the JSON file to the league owner for review. Your drafts remain open.");
                return;
            }
            await savePinfallEntries(token, entries);
            setSavedKeys(current => new Set([...current, ...entries.map(pinfallKey)]));
            const submitted = new Set(entries.map(entry => entry.playerId));
            setDrafts(current => Object.fromEntries(Object.entries(current).filter(([id, item]) =>
                !submitted.has(id) || item !== drafts[id])));
            if (submitted.has(playerId)) setPlayerId("");
            const remaining = Object.keys(drafts).length - entries.length;
            setMessage(`Saved pinfall data for ${entries.length} bowler(s). ${remaining} draft(s) remain. Scores appear after GitHub Pages updates.`);
        } catch (error) { setMessage(error instanceof Error ? error.message : "Could not save pin leaves."); }
        finally { setBusy(false); }
    }

    return <div className="container-md bls-pinfall-page">
        <h1>Pinfall Data Input</h1>
        <p>Starting with the Winter 2026–27 league, add frame scores and pins left after each first ball for Pins Go Boom! or Hookers &amp; Bowl. Existing BinBin results and opponent data are left intact.</p>
        {leagueStatus === "loading" && <Alert variant="info">Loading BinBin leagues…</Alert>}
        {leagueStatus === "ready" && !leagues.length && <Alert variant="info">The next beer league is not yet available in BinBin. This form will show it when Bindul publishes it.</Alert>}
        <Alert variant="info">Photos stay on this device. {token ? "Review scores before publishing to GitHub." : "Download confirmed scores and give the file to the league owner."}</Alert>
        <Card className="bls-profile-card mb-4"><CardBody>
            <fieldset disabled={busy}>
            <div className="row g-3">
                <Form.Group className="col-md-6" controlId="pinfall-league"><Form.Label>League</Form.Label><Form.Select value={leagueId} disabled={!leagues.length} onChange={event => { setDetails(null); setLeagueId(event.target.value); setTeamId(""); setWeek(0); setPlayerId(""); setDrafts({}); }}>{!leagues.length && <option value="">Awaiting next season</option>}{leagues.map(league => <option value={league.id} key={league.id}>{league.name}</option>)}</Form.Select></Form.Group>
                <Form.Group className="col-md-6" controlId="pinfall-team"><Form.Label>Team</Form.Label><Form.Select value={teamId} onChange={event => { setTeamId(event.target.value); setWeek(0); setPlayerId(""); setDrafts({}); }}><option value="">Choose a team</option>{details?.teams.filter(item => isFocusTeam(item.name)).map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</Form.Select></Form.Group>
                <Form.Group className="col-md-6" controlId="pinfall-league-night"><Form.Label>League night</Form.Label><Form.Select value={week} onChange={event => { setWeek(Number(event.target.value)); setPlayerId(undefined); setDrafts({}); }}><option value={0}>Choose a night</option>{matchups.map(item => <option value={item.week} key={item.week}>Week {item.week} · {dateLabel(item)}{item.opponent?.teamId ? ` · vs ${details?.otherTeams.find(other => other.id === item.opponent?.teamId)?.name ?? "opponent"}` : ""}</option>)}</Form.Select></Form.Group>
                <Form.Group className="col-md-6" controlId="pinfall-bowler"><Form.Label>Bowler</Form.Label><Form.Select value={playerId} disabled={busy} onChange={event => { setPlayerId(event.target.value); setActiveGame(0); setMessage(""); }}><option value="">Choose a bowler</option>{playerChoices.map(item => <option value={item.id} key={item.id}>{item.name ?? item.id}{drafts[item.id ?? ""]?.confirmed ? " ✓" : drafts[item.id ?? ""] ? " · draft" : ""}</option>)}</Form.Select></Form.Group>
            </div>
            {token && matchup && <Form.Group className="mt-3" controlId="pinfall-import">
                <Form.Label>Import a scorekeeper’s JSON for this night</Form.Label>
                <Form.Control type="file" accept=".json,application/json" onChange={event => { void importData(event as ChangeEvent<HTMLInputElement>); }} />
            </Form.Group>}
            {player && <div className="mt-4"><Form.Group controlId="pinfall-image"><Form.Label>Scorecard image for {team?.roster.find(item => item.id === playerId)?.name ?? playerId}</Form.Label><Form.Control type="file" accept="image/*" disabled={busy} onChange={selectPhoto} /><Form.Text>One image shows this bowler’s three games. Up to four bowlers can be added for the selected night.</Form.Text></Form.Group></div>}
            {draft && player && <div className="mt-4"><h2 className="h5">{draft.file?.name ?? "Imported scores"}</h2>{draft.file && <p className="small">The three boxes should cover only the pin diagrams across frames 1–10. Select a game below, then drag its box on the photo if it needs adjusting.</p>}
                <div className="bb-review-stage" role="status">
                    {draft.confirmed ? "Bowler confirmed" : draft.reviewedGames.every(Boolean) ? "Ready to confirm" :
                        busy ? "Working…" : draft.decks ? "Review · " + draft.reviewedGames.filter(Boolean).length + " of 3 games checked" : "Check the selection"}
                </div>
                <div className="d-flex gap-2 mb-2">{[0, 1, 2].map(game => <Button type="button" size="sm" key={game} variant={game === activeGame ? "primary" : "outline-primary"} onClick={() => { setActiveGame(game); }}>Game {game + 1}</Button>)}</div>
                {draft.file && <><canvas data-reading={Boolean(draft.decks)} ref={canvasRef} className="bls-pinfall-photo" role="img" aria-label="Scorecard image with adjustable game pin-diagram rows" onPointerDown={startDrag} onPointerUp={finishDrag} onPointerCancel={finishDrag} />
                <div className="mt-2"><Button type="button" variant="outline-primary" disabled={busy} onClick={() => { void readPhoto(); }}>{busy ? "Reading photo…" : recordedPlayer ? "Read pin diagrams" : "Read pin diagrams and scores"}</Button></div></>}
                {draft.decks && <div className="mt-4"><p className="small">Tap a pin to cycle through down on first ball, outlined and left standing, then green and hit on the second ball. Correct all frame marks before reviewing.</p>
                    <h3 className="h6">Game {activeGame + 1} · {player.games[activeGame].inFrames.every(frame => frame.length > 0) ? `${player.games[activeGame].scratchScore} pins` : "scores needed"}</h3>
                    {player.games[activeGame].inFrames.some((rolls, frame) => deckIssue(draft.decks![activeGame][frame], rolls)) &&
                        <button type="button" className="btn btn-sm btn-outline-primary mb-2" onClick={nextIssue}>Next issue</button>}
                    <div ref={issueList} className="bls-pinfall-frames">{player.games[activeGame].inFrames.map((rolls, frame) => <div key={frame}><div className="small fw-semibold">Frame {frame + 1}</div>{!recordedPlayer && <Form.Control size="sm" className="mb-2" aria-label={`Game ${activeGame + 1}, frame ${frame + 1} score marks`} value={draft.marks[activeGame][frame]} maxLength={frame === 9 ? 6 : 4} onChange={event => { const marks = draft.marks.map((row, game) => game === activeGame ? row.map((value, index) => index === frame ? event.target.value.toUpperCase() : value) : row); updateDraft({...draft, marks, reviewedGames: draft.reviewedGames.map((value, game) => game === activeGame ? false : value), confirmed: false}); }} /> }<PinDeckEditor deck={draft.decks![activeGame][frame]} rolls={rolls} onChange={next => { changeDeck(activeGame, frame, next); }} /></div>)}</div>
                    <div className="d-flex flex-wrap gap-2 mt-3"><Button type="button" variant="outline-primary" disabled={draft.reviewedGames[activeGame] || player.games[activeGame].inFrames.some((rolls, frame) => deckIssue(draft.decks![activeGame][frame], rolls))} onClick={() => { updateDraft({...draft, reviewedGames: draft.reviewedGames.map((value, index) => index === activeGame ? true : value)}); }}>{draft.reviewedGames[activeGame] ? "Game reviewed" : `Mark game ${activeGame + 1} reviewed`}</Button>
                    <Button type="button" onClick={confirmPlayer} disabled={draft.confirmed || !draft.reviewedGames.every(Boolean)}>{draft.confirmed ? "Bowler confirmed" : "Confirm this bowler"}</Button></div>
                </div>}
            </div>}
            </fieldset>
            {message && <Alert variant={message.startsWith("Saved pinfall") || message.startsWith("Bowler confirmed") ? "success" : "info"} className="mt-3" role="status">{message.startsWith("Saved pinfall") && <span aria-hidden="true">✓ </span>}{message}</Alert>}
            {Object.values(drafts).some(item => item.confirmed) && <div className="mt-4"><p>{Object.values(drafts).filter(item => item.confirmed).length} of up to 4 bowlers confirmed.</p><Button type="button" disabled={busy} onClick={() => { void saveData(); }}>{busy ? "Working…" : token ? "Save reviewed data to BLS" : "Download reviewed scores"}</Button></div>}
        </CardBody></Card>
    </div>;
}

function eligibleLeagues(index:Awaited<ReturnType<typeof leagueInfoListFetcher>>){
    return index.seasons.flatMap(season => season.leagues).filter(league => league.hasData() && pinfallLeagueIsOnOrAfter(league.id, FIRST_PINFALL_LEAGUE_ID) && league.teams.some(team => isFocusTeam(team.name)));
}
export default function PinfallInput() {
    const [attempt,retry]=useState(0);
    const [availability,status]=useState("Checking league availability…");
    useEffect(()=>{
        let active=true;
        void leagueInfoListFetcher().then(index=>{if(active)status(eligibleLeagues(index).length?"":"Waiting for Winter 2026–27");}).catch(()=>{if(active)status("Couldn’t check availability. Refresh to retry.");});
        return ()=>{active=false;};
    },[attempt]);
    const [exportOnly, setExportOnly] = useState(false);
    const [token, setToken] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [checking, setChecking] = useState(false);

    async function unlock(event: SyntheticEvent<HTMLFormElement>) {
        event.preventDefault();
        setChecking(true);
        try {
            await verifyPinfallToken(password.trim());
            setToken(password.trim());
            setPassword("");
            setError("");
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Could not check the access string.");
        } finally {
            setChecking(false);
        }
    }

    if (exportOnly || token) return <PinfallInputForm token={token || undefined} />;
    return <div className="container-md bls-pinfall-page">
        <h1>Pinfall Data Input</h1>
        <Card className="bls-profile-card"><CardBody>
            <h2 className="h5">Scorekeepers</h2>
            <p>Review games on this device, then download a file for the league owner. No sign-in is required.</p>
            {availability&&<><div className="night-stage compact" role="status"><h2>{availability}</h2></div><p>Entry opens when a qualifying league publishes scores for a tracked team.</p>
            <Button className="me-2" variant="outline-secondary" disabled={availability.startsWith("Checking")} onClick={()=>{status("Checking league availability…");retry(n=>n+1);}}>Check again</Button></>}<Button onClick={() => { setPassword(""); setExportOnly(true); }} disabled={checking||Boolean(availability)}>Enter scores</Button>
            <details className="mt-4"><summary>Repository owner · review and publish</summary>
            <p className="mt-2">Use your own GitHub token only. Never share it with scorekeepers.</p>
            <Form onSubmit={event => { void unlock(event); }}>
                <Form.Group className="mb-3" controlId="pinfall-password">
                    <Form.Label>Owner’s GitHub token</Form.Label>
                    <Form.Control type="password" value={password} onChange={event => { setPassword(event.target.value); setError(""); }} autoComplete="off" required />
                </Form.Group>
                {error && <Alert variant="danger" role="alert">{error}</Alert>}
                <Button type="submit" disabled={checking}>{checking ? "Checking…" : "Open input"}</Button>
            </Form></details>
        </CardBody></Card>
    </div>;
}
