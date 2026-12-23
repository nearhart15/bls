import {TeamLogo} from "../team-logo";
import {useMyPlayer} from "../my-player";
import "../../../sass/rivalry-studio.scss";
import {useId, useMemo, useRef, useState} from "react";
import {ArrowLeftRight, ArrowRight, Check2, Copy, LightningChargeFill} from "react-bootstrap-icons";
import {useSearchParams} from "react-router";
import type {DataSource} from "../data-source";
import {readStorage} from "../safe-storage";
import {buildRivalryPath, resolveRivalry, type RivalBowler} from "./rivalry-data";

interface Scope {mode: "career" | "season"; season?: string; leagueId?: string}
const numberFormat = new Intl.NumberFormat("en-US", {maximumFractionDigits: 1});

export function useRivalryMatchup(rows: RivalBowler[], source: DataSource, scope?: Scope) {
    const [params, setParams] = useSearchParams();
    const savedId = useMyPlayer(source)?.playerId ?? readStorage("bls-home-bowler-" + source);
    const requestedA = params.get("a"), requestedB = params.get("b");
    const pair = useMemo(() => resolveRivalry(rows, requestedA, requestedB, savedId), [rows, requestedA, requestedB, savedId]);
    const sharePath = buildRivalryPath(source, pair.a?.id ?? "", pair.b?.id, scope);
    function update(a: string, b?: string) {
        const path = buildRivalryPath(source, a, b, scope);
        setParams(new URLSearchParams(path.split("?")[1]), {replace: true});
    }
    function choose(side: "a" | "b", id: string) {
        if (side === "a") {
            const next = resolveRivalry(rows, id, null, null);
            update(next.a?.id ?? "", next.b?.id);
        } else if (pair.a && id !== pair.a.id && rows.some(row => row.id === id && row.games > 0)) {
            update(pair.a.id, id);
        }
    }
    function swap() { if (pair.a && pair.b) update(pair.b.id, pair.a.id); }
    const selectionAdjusted = Boolean(rows.length && ((requestedA && requestedA !== pair.a?.id) || (requestedB && requestedB !== pair.b?.id)));
    return {...pair, choose, swap, sharePath, selectionAdjusted};
}

export default function RivalryStudio({source, scopeLabel, rows, matchup}: {
    source: DataSource; scopeLabel: string; rows: RivalBowler[];
    matchup: ReturnType<typeof useRivalryMatchup>;
}) {
    const {a, b, suggestions, choose, swap, sharePath} = matchup;
    const fieldId = useId();
    function picker(side:"a"|"b"){
        const selected=side==="a"?a:b;
        return <RivalPicker key={side+":"+sharePath} id={fieldId+"-"+side} label={side==="a"?"Your bowler":"The challenger"} selected={selected} exclude={side==="b"?a?.id:undefined} rows={rows} choose={id=>{choose(side,id);}}/>;
    }
    const linkInput = useRef<HTMLInputElement>(null);
    const [copyState, setCopyState] = useState<{path: string; result: "copied" | "manual"} | null>(null);
    const currentCopy = copyState && copyState.path === sharePath ? copyState.result : null;
    const shareUrl = window.location.origin + window.location.pathname + "#" + sharePath;
    async function copyLink() {
        try {
            if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
            await navigator.clipboard.writeText(shareUrl);
            setCopyState({path: sharePath, result: "copied"});
        } catch { setCopyState({path: sharePath, result: "manual"}); }
    }
    return <section className="bls-rivalry-studio" aria-labelledby={fieldId + "-title"}>
        <header className="bls-rivalry-header">
            <div><span className="bls-rivalry-kicker"><LightningChargeFill aria-hidden="true"/> Head to head, without the guesswork</span>
                <h1 id={fieldId + "-title"}>Rivalry Studio<span aria-hidden="true">.</span></h1>
                <p>Pick a bowler. Find a rival. Let the numbers talk.</p></div>
            <span className="bls-rivalry-source">{source === "api" ? "A.B.C. Data" : "BinBin Data"}<small>{scopeLabel}</small></span>
        </header>
        <div className="bls-rivalry-pickers">
            {picker("a")}
            <button className="bls-rivalry-swap" type="button" aria-label="Swap bowlers" disabled={!a || !b} onClick={swap}><ArrowLeftRight aria-hidden="true"/></button>
            {picker("b")}
        </div>
        {matchup.selectionAdjusted && <p className="bls-rivalry-method" role="status">Some linked bowlers are unavailable in this scope. Showing an available matchup.</p>}
        {a && suggestions.length > 0 ? <div className="bls-rivalry-suggestions">
            <div className="bls-rivalry-section-heading"><h2>Close averages. Good company.</h2><p>Suggested rivals for {a.name}, using the same scope.</p></div>
            <div className="bls-rivalry-options">{suggestions.map(rival => <button type="button" key={rival.id} aria-label={"Compare " + a.name + " with " + rival.name}
                aria-pressed={b?.id === rival.id} className="bls-rivalry-option" onClick={() => { choose("b", rival.id); }}>
                <span className="bls-rivalry-rival-name">{rival.name}<ArrowRight aria-hidden="true"/></span>
                <span className="bls-rivalry-team"><TeamLogo name={rival.teamName} compact/>{rival.teamName || "League bowler"}</span>
                <strong>{numberFormat.format(rival.average!)}<small> average</small></strong>
                <span className="bls-rivalry-gap">{numberFormat.format(rival.gap)} pins apart <span>· {rival.games} games</span></span>
            </button>)}</div>
            <p className="bls-rivalry-method">Based on recorded averages, not a prediction. Game counts show the sample behind each number.</p>
        </div> : <p className="bls-rivalry-method" role="status">{a ? rows.filter(row => row.games > 0).length < 2 ? "A comparison needs two bowlers with recorded games in this scope." : "Not enough recorded averages to suggest a rival in this scope. You can still choose another bowler." : source === "api" ? "The current league sheet has no bowlers with recorded games yet." : "No recorded games in this scope yet. Choose another season or league below."}</p>}
        {a && b && <AverageComparison a={a} b={b}/>}
        {a && b && <div className="bls-rivalry-share">
            <p><strong>{a.name} <span>vs.</span> {b.name}</strong><small>Your detailed comparison is ready below.</small></p>
            <button type="button" onClick={() => { void copyLink(); }}>{currentCopy === "copied" ? <Check2 aria-hidden="true"/> : <Copy aria-hidden="true"/>}{currentCopy === "copied" ? "Link copied" : "Copy matchup link"}</button>
            {currentCopy === "manual" && <div className="bls-rivalry-manual-link"><label htmlFor={fieldId + "-link"}>Select and copy the matchup link below.</label><input ref={linkInput} id={fieldId + "-link"} aria-label="Matchup link" readOnly value={shareUrl} onFocus={() => { linkInput.current?.select(); }}/></div>}
            <span className="visually-hidden" role="status">{currentCopy === "copied" ? "Link copied" : currentCopy === "manual" ? "Select and copy the matchup link below." : ""}</span>
        </div>}
    </section>;
}

export function AverageComparison({a,b}: {a:RivalBowler; b:RivalBowler}) {
    const average = (p:RivalBowler) => p.average != null && Number.isFinite(p.average) && p.average >= 0
        ? Math.round(p.average * 10) / 10 : null;
    const left = average(a), right = average(b);
    const scale = Math.max(1, left ?? 0, right ?? 0);
    const gap = left == null || right == null ? null : Math.round((left - right) * 10) / 10;
    const leader = gap == null || gap === 0 ? null : gap > 0 ? a : b;
    const label = (p:RivalBowler) => a.name === b.name ? p.name + " (" + (p === a ? "A" : "B") + ")" : p.name;
    return <section className="bls-average-duel" aria-label="Scoring averages">
        <div className="bls-average-heading">
            <strong>Average per game</strong>
            <span role="status">{gap == null ? "Comparison unavailable" : !leader ? "Tied at displayed precision" :
                label(leader) + " leads by " + numberFormat.format(Math.abs(gap)) + (Math.abs(gap) === 1 ? " pin" : " pins")}</span>
        </div>
        {[a,b].map(player => {
            const score = average(player);
            return <div key={player.id} className="bls-average-row" data-leading={leader === player}>
                <span>{label(player)}</span>
                <strong>{score == null ? "—" : numberFormat.format(score)}</strong>
                <div aria-hidden="true"><i style={{width: (score ?? 0) / scale * 100 + "%"}}/></div>
            </div>;
        })}
    </section>;
}

function RivalPicker({id,label,selected,exclude,rows,choose}:{id:string;label:string;selected?:RivalBowler|null;exclude?:string;rows:RivalBowler[];choose:(id:string)=>void}){
    const [term,filter]=useState("");
    const available=rows.filter(row=>row.games>0);
    const name=(row:RivalBowler)=>row.name+(row.teamName?" · "+row.teamName:"");
    const matches=available.filter(row=>name(row).toLowerCase().includes(term.trim().toLowerCase()));
    const choices=matches.filter(row=>row.id!==exclude);
    return <div>
        <label htmlFor={id}>{label}</label>
        <input type="search" className="form-control mb-1" aria-label={"Search "+label.toLowerCase()} placeholder="Find by name or team" value={term} onChange={e=>{filter(e.target.value);}} onKeyDown={e=>{if(e.key==="Escape")filter("");if(e.key==="Enter"&&term.trim()&&choices.length===1){choose(choices[0].id);filter("");}}}/>
        {term.trim()?<>
            <small role="status">{choices.length} available{matches.length>choices.length?" · Already selected on the other side":""}</small>
            <div style={{maxHeight:205,overflowY:"auto"}}>{choices.map(row=><button className="btn text-start w-100" key={row.id} onClick={()=>{choose(row.id);filter("");}}>{name(row)}</button>)}</div>
        </>:<select id={id} value={selected?.id??""} disabled={!selected} onChange={e=>{choose(e.target.value);}}>
            {!selected&&<option value="">{exclude?"Another bowler needs recorded games":"No recorded games in this scope"}</option>}
            {available.map(row=><option key={row.id} value={row.id} disabled={row.id===exclude}>{name(row)}</option>)}
        </select>}
    </div>;
}
