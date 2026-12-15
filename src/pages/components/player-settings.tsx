import {useMemo, useState} from "react";
import {ChevronDown} from "react-bootstrap-icons";
import {Link} from "react-router";
import type {PlayerAppearanceSlice} from "../../data/player/player-aggregate";
import {type DataSource, useDataSource} from "./data-source";
import {usePlayerIndexData} from "./player/use-player-index-data";
import {saveMyPlayer, useMyPlayer} from "./my-player";

const teamKey = (team: {leagueId: string; teamId: string}) => JSON.stringify([team.leagueId, team.teamId]);

function Roster({source}: {source: DataSource}) {
    const {data, isLoading, error} = usePlayerIndexData(source);
    const saved = useMyPlayer(source);
    const [draft, setDraft] = useState<string>();
    const [failed, setFailed] = useState(false);
    const teams = useMemo(() => {
        const unique = new Map<string, PlayerAppearanceSlice>();
        for (const player of data ?? []) {
            for (const team of player.appearanceSlices) {
                if (team.teamId && team.leagueId) unique.set(teamKey(team), team);
            }
        }
        return [...unique.values()].sort((a, b) => b.season.localeCompare(a.season) || a.teamName.localeCompare(b.teamName));
    }, [data]);
    const key = draft ?? (saved ? teamKey(saved) : "");
    const team = teams.find(item => teamKey(item) === key);
    const roster = (data ?? []).filter(player => player.appearanceSlices.some(item => teamKey(item) === key))
        .sort((a, b) => a.name.localeCompare(b.name));
    const current = saved && data?.find(player => player.id === saved.playerId &&
        player.appearanceSlices.some(item => teamKey(item) === teamKey(saved)));

    return <div className="px-2 pb-2 d-grid gap-2">
        {isLoading ? <small role="status">Loading teams…</small>
            : error || !teams.length ? <small role="status">No rosters available for this source.</small>
            : <>
                <label className="p-0" htmlFor="my-team">My team</label>
                <select className="form-select form-select-sm" id="my-team" value={team ? key : ""}
                    onChange={event => { setDraft(event.target.value); }}>
                    <option value="">Choose a team</option>
                    {teams.map(item => <option key={teamKey(item)} value={teamKey(item)}>
                        {item.teamName || item.teamId}{source === "frame" && " · " + item.season + " · " + item.leagueName}
                    </option>)}
                </select>
                <label className="p-0" htmlFor="my-player">My name</label>
                <select className="form-select form-select-sm" id="my-player" disabled={!team}
                    value={saved && teamKey(saved) === key ? current?.id ?? "" : ""}
                    onChange={event => {
                        if (!team || !event.target.value) return;
                        const ok = saveMyPlayer(source, {leagueId: team.leagueId, teamId: team.teamId, playerId: event.target.value});
                        setFailed(!ok);
                        if (ok) setDraft(undefined);
                    }}>
                    <option value="" disabled>Choose a player</option>
                    {roster.map(player => <option key={player.id} value={player.id}>{player.name}</option>)}
                </select>
                <small role="status">{draft !== undefined ? "Choose your name to save this team and player." : current ? <>Default player · <Link to={"/player/" + encodeURIComponent(current.id)}>{current.name}</Link></>
                    : saved ? "Your saved player is no longer on this roster. Choose again." : "Choose your name to save your default for this data source."}</small>
            </>}
        {saved && <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => {
            setFailed(!saveMyPlayer(source, null));
            setDraft(undefined);
        }}>Clear default</button>}
        {failed && <small role="alert">Couldn’t save this change on your device.</small>}
    </div>;
}

export default function PlayerSettings() {
    const {source, setSource} = useDataSource();
    const [open, setOpen] = useState(false);
    return <details className="bls-appearance" onToggle={event => { setOpen(event.currentTarget.open); }}>
        <summary className="dropdown-item">My player
            <span className="bls-theme-current">{source === "api" ? "A.B.C." : "BinBin"}</span>
            <ChevronDown size={14} aria-hidden="true"/>
        </summary>
        {open && <>
            <div className="px-2">
                <label className="p-0" htmlFor="my-source">Stats data source</label>
                <select className="form-select form-select-sm" id="my-source" value={source}
                    onChange={event => { setSource(event.target.value === "api" ? "api" : "frame"); }}>
                    <option value="frame">BinBin Data</option>
                    <option value="api">A.B.C. Data</option>
                </select>
            </div>
            <Roster key={source} source={source}/>
        </>}
    </details>;
}
