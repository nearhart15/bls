import {BowlerSelectionContext} from "./current-bowler";
import {canonicalPlayerId} from "../../../data/player/api-identity";
import {useMyPlayer} from "../my-player";
import {useContext,useId, useMemo, useRef, useState} from "react";
import {ArrowRight, Bullseye, Calendar3, Search, Trophy} from "react-bootstrap-icons";
import {Link} from "react-router";

import type {PlayerListEntry} from "../../../data/player/player-aggregate";
import {type DataSource, useDataSource} from "../data-source";
import {usePlayerIndexData} from "../player/use-player-index-data";
import {readStorage, writeStorage} from "../safe-storage";
import BowlerDashboard from "./bowler-dashboard";
import {usePrimaryBall} from "../primary-ball";
import {bowlerSeasonPreview, bowlerTeamNames, currentBowlerSeason, findBowlers} from "./bowler-launchpad-data";

const averageFormat = new Intl.NumberFormat("en-US", {minimumFractionDigits: 1, maximumFractionDigits: 1});

function PrimaryBallHome() {
    const ball = usePrimaryBall();
    if (!ball) return null;
    return <div className="bb-home-primary-ball">
        <span>Your primary ball</span>
        <Link to="/settings" className="bb-home-ball-name" aria-label={`Your primary ball: ${ball}. Edit in Settings`}>{ball}</Link>
    </div>;
}

function BowlerFinder({source, compact, preferred}: {source: DataSource; compact: boolean; preferred?: string}) {
    const {data, isLoading, error} = usePlayerIndexData(source);
    const selectForLab=useContext(BowlerSelectionContext);
    const [query, setQuery] = useState("");
    const [selectedId, setSelectedId] = useState(() => preferred ?? readStorage(`bls-home-bowler-${source}`));
    const switcher = useRef<HTMLDetailsElement>(null);
    const inputId = useId();
    const resultsId = useId();
    const players = useMemo(() => findBowlers(data ?? [], query), [data, query]);
    const season = useMemo(() => currentBowlerSeason(data ?? []), [data]);
    const selected = useMemo(() => data?.find(player => player.id === canonicalPlayerId(selectedId ?? ""))
        ?? findBowlers(data ?? [], "")[0], [data, selectedId]);

    function closeSwitcher() {
        if (!switcher.current) return;
        switcher.current.open = false;
        switcher.current.querySelector("summary")?.focus();
        setQuery("");
    }

    function choose(player: PlayerListEntry) {
        setSelectedId(player.id);
        selectForLab?.(player.id);
        if (!preferred && !player.id.startsWith("api-unresolved-")) writeStorage(`bls-home-bowler-${source}`, player.id);
        if (compact) closeSwitcher();
    }

    const finder = (
        <form className="bls-bowler-finder" role="search" onSubmit={event => {
            event.preventDefault();
            if (players[0]) choose(players[0]);
        }}>
            <label htmlFor={inputId}>Find your bowler</label>
            <div className="bls-bowler-search">
                <Search aria-hidden="true"/>
                <input id={inputId} type="search" autoComplete="off" value={query}
                    placeholder="Search name or team…" aria-controls={resultsId}
                    onChange={event => { setQuery(event.target.value); }}/>
            </div>
            <div id={resultsId} className="bls-bowler-results" aria-busy={isLoading}>
                {isLoading ? <p role="status">Finding your league’s bowlers…</p>
                    : error ? <p role="status">Bowler search is unavailable. <Link to="/player">Try the player directory <ArrowRight/></Link></p>
                    : players.length === 0 ? <p role="status">{query.trim() ? `No bowlers match “${query}”. Try a name or team.` : "No bowlers are available for this source yet."}</p>
                    : <>
                        <p className="bls-bowler-results-label" role="status">{query.trim() ? `${players.length} ${players.length === 1 ? "bowler" : "bowlers"} found` : "Start with a familiar face"}</p>
                        <div className="bls-bowler-choices">
                            {players.slice(0, 4).map(player => <button key={player.id} type="button"
                                className="bls-bowler-choice" aria-pressed={selected?.id === player.id}
                                onClick={() => { choose(player); }}>
                                <span className="bls-bowler-initial" aria-hidden="true">{player.name.trim().slice(0, 1)}</span>
                                <span className="bls-bowler-choice-text"><strong>{player.name}</strong><small>{bowlerTeamNames(player).join(" · ") || "League bowler"}</small></span>
                                <ArrowRight aria-hidden="true"/>
                            </button>)}
                        </div>
                        {players.length > 4 && <Link className="bls-bowler-directory" to="/player">Explore all bowlers <ArrowRight aria-hidden="true"/></Link>}
                    </>}
            </div>
        </form>
    );

    if (compact) {
        return (
            <section className="bb-home" aria-labelledby="launchpad-title">
                <div className="bb-home-tools">
                    <Link to="/settings?open=player">My player</Link>
                    <button className="home-return" type="button" onClick={() => {
                        window.scrollTo({top:0,behavior:"instant"});
                        document.querySelector<HTMLElement>(".bls-nav .navbar-brand")?.focus({preventScroll:true});
                    }}>↑ Top</button>
                    <span><Calendar3 aria-hidden="true"/>{season || "Season overview"}</span>
                    <details ref={switcher}
                        onToggle={event => {
                            if (event.currentTarget.open) event.currentTarget.querySelector("input")?.focus();
                        }}
                        onKeyDown={event => { if (event.key === "Escape") closeSwitcher(); }}>
                        <summary><Search aria-hidden="true"/>Change bowler</summary>
                        {finder}
                    </details>
                </div>
                <PrimaryBallHome/>
                {selected && !error && !isLoading
                    ? <BowlerDashboard key={selected.id} player={selected} season={season} source={source}/>
                    : <div className="bb-home-hero" role="status">
                        <div className="bb-home-identity">
                            <h1 id="launchpad-title">{isLoading ? "Loading scores…" : error ? "Scores unavailable" : "No bowlers yet"}</h1>
                        </div>
                        <Link to="/player" className="bb-home-action">Player directory <ArrowRight aria-hidden="true"/></Link>
                    </div>}
            </section>
        );
    }

    const stats = selected ? bowlerSeasonPreview(selected, season) : null;
    const selectedTeams = selected ? bowlerTeamNames(selected, season).join(" · ") : "";
    return (
        <section className="bls-launchpad" aria-labelledby="launchpad-title">
            <div className="bls-launchpad-intro">
                <div className="bls-launchpad-eyebrow"><span/> Pins Go Boom! & friends</div>
                <h1 id="launchpad-title">Your game.<br/><span>Front and center.</span></h1>
                <p className="bls-launchpad-copy">Every score tells a story. Find yours.</p>

                <PrimaryBallHome/>
                {finder}
            </div>

            <div className="bls-bowler-pass" aria-label="Bowler season preview" aria-live="polite" aria-atomic="true">
                <div className="bls-bowler-pass-top"><span><Bullseye aria-hidden="true"/> Season snapshot</span><span className="bls-bowler-pass-mark" aria-hidden="true">BLS / 01</span></div>
                {selected && stats && !isLoading && !error ? <>
                    <div className="bls-bowler-identity">
                        <span className="bls-bowler-monogram" aria-hidden="true">{selected.name.trim().slice(0, 1)}</span>
                        <span className="bls-bowler-scope">{source === "api" ? "Current league sheet" : "BinBin season"}{season ? ` · ${season}` : ""}</span>
                        <h2>{selected.name}</h2>
                        <p>{selectedTeams || "No team recorded this season"}</p>
                    </div>
                    <dl className="bls-bowler-numbers">
                        <div className="bls-bowler-average"><dt>Season average</dt><dd>{stats.average != null && Number.isFinite(stats.average) ? averageFormat.format(stats.average) : "—"}</dd></div>
                        <div><dt>High game</dt><dd>{stats.games > 0 && stats.highGame > 0 ? stats.highGame : "—"}</dd></div>
                        <div><dt>Games bowled</dt><dd>{stats.games}</dd></div>
                    </dl>
                    {stats.games === 0 && <p className="bls-bowler-no-games">No games recorded this season. Your profile has the full story.</p>}
                    <Link className="bls-bowler-profile" to={`/player/${encodeURIComponent(selected.id)}`}>Open {selected.name}’s stats <ArrowRight aria-hidden="true"/></Link>
                    <p className="bls-bowler-pass-note">Set your default in Settings → My player.</p>
                </> : <div className="bls-bowler-pass-empty"><Trophy aria-hidden="true"/><h2>Your next bragging right starts here.</h2><p>Pick a bowler to see their season at a glance.</p><Link to="/player">Explore the player directory <ArrowRight aria-hidden="true"/></Link></div>}
            </div>
        </section>
    );
}

export default function BowlerLaunchpad({compact = false}: {compact?: boolean}) {
    const {source} = useDataSource();
    const player = useMyPlayer(source);
    return <BowlerFinder key={source + ":" + (player?.playerId ?? "")} source={source} compact={compact} preferred={player?.playerId}/>;
}
