import {useEffect,useRef,useState} from 'react'
import {Link} from 'react-router'
import {TeamLogo} from './components/team-logo'
export const matchUrl='/league/2627-fall-beer/2627-fall-beer-18'
export function Info(){
 const ref=useRef<HTMLDialogElement>(null)
 return <><button className="night-btn" onClick={()=>ref.current?.showModal()}>How scores differ</button>
 <dialog className="night-info" ref={ref} aria-label="Scoring sources"><button className="btn btn-secondary float-end" onClick={()=>ref.current?.close()}>Close</button>
 <h2>Two records</h2><p>BinBin calculates scratch averages from recorded games. Missing nights and blind scores don’t count as games you bowled.</p>
 <p>A.B.C. publishes official standings. Its sheet can include nights missing from the frame history, substitutions and league adjustments. Use that sheet for division position.</p>
 <p>Handicap adds pins to scratch scores under the league’s rules. A lower handicap means fewer bonus pins.</p><Link to="/player/handicap" onClick={()=>ref.current?.close()}>Handicap guide</Link></dialog></>
}
export function Match({a,b,result,meta,note}:{a:string;b:string;result:string;meta:string;note:string}){
 return <section className="night-stage"><div className="night-kicker">Match night · BinBin</div><p>{meta}</p>
 <div className="night-versus"><div><TeamLogo name={a}/>{a}</div><strong>{result}</strong><div><TeamLogo name={b}/>{b}</div></div>
 <p>{note}</p><Link className="night-btn filled" to="/player/ne1">Nick’s profile</Link> <Info/></section>
}
export function Trend({scores,select,active}:{scores:number[];select?:(i:number)=>void;active?:number}){
 const low=Math.min(...scores),range=Math.max(1,Math.max(...scores)-low)
 const xy=scores.map((v,i)=>[5+90*i/Math.max(1,scores.length-1),78-54*(v-low)/range])
 return <div className="night-plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon points={'5,100 '+xy.join(' ')+' '+xy[xy.length-1]?.[0]+',100'} fill="currentColor" opacity=".09"/><polyline points={xy.join(' ')} stroke="currentColor" strokeWidth="3" fill="none" vectorEffect="non-scaling-stroke"/></svg>
 {xy.map(([x,y],i)=>select?<button key={i} style={{left:x+'%',top:y+'%'}} aria-label={'Game '+(i+1)+' · '+scores[i]} aria-pressed={active===i} onClick={()=>{ select(i); }}>{scores.length<=5?scores[i]:''}</button>:null)}</div>
}
interface Highlight {label:string;value:string;caption:string;go:()=>void}
const intervalMs = 5500;

export function Gallery({cards}: {cards: Highlight[]}) {
    const [index, setIndex] = useState(0);
    const [playing, setPlaying] = useState(false);
    const start = useRef(0);
    const count = cards.length;
    const current = index % count;
    const card = cards[current];

    useEffect(() => {
        if (!playing || count < 2) return;
        const timer = setInterval(() => { setIndex(n => (n + 1) % count); }, intervalMs);
        return () => { clearInterval(timer); };
    }, [playing, count]);

    if (!card) return null;

    function move(n: number) {
        setPlaying(false);
        setIndex((n + count) % count);
    }

    function togglePlayback() {
        // Show the first change on the tap itself, then allow time to read each highlight.
        if (!playing) setIndex(n => (n + 1) % count);
        setPlaying(!playing);
    }

    return <section className="night-gallery" tabIndex={0} aria-label="Your season at a glance"
        onKeyDown={e => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            e.preventDefault();
            move(current + (e.key === "ArrowRight" ? 1 : -1));
        }}
        onTouchStart={e => { start.current = e.touches[0].clientX; }}
        onTouchEnd={e => {
            const distance = start.current - e.changedTouches[0].clientX;
            if (Math.abs(distance) > 45) move(current + Math.sign(distance));
        }}>
        <button type="button" className="night-slide" data-page={current}
            onClick={() => { setPlaying(false); card.go(); }} aria-live={playing ? "off" : "polite"}>
            <span key={card.label}>{card.label}<strong>{card.value}</strong>{card.caption}</span>
        </button>
        {count > 1 && <div>
            {cards.map((item, n) => <button type="button" key={item.label} aria-label={item.label}
                aria-pressed={current === n} onClick={() => { move(n); }}>
                <i>{playing && current === n && <span aria-hidden="true" style={{animationDuration: intervalMs + "ms"}}/>}</i>
            </button>)}
            <button type="button" className="night-play" onClick={togglePlayback}>{playing ? "Pause" : "Play"}</button>
        </div>}
    </section>;
}
