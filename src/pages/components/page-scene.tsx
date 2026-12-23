import {rackMotion, strikeMotion} from "./strike-motion";
import {useEffect, useId, useRef} from "react";
import {Link} from "react-router";
import {ArrowRight} from "react-bootstrap-icons";
import {followScroll} from "./follow-scroll";
import {seasonBall} from "./home/season-ball";
import PinRack from "./pin-rack";
import MotionRings from "./motion-rings";
import "../../sass/page-scene.scss";

type Art = "ball" | "rack" | "duel" | "graph" | "cup" | "palette";
type Chapter = readonly [string, string, Art, string, string];
const pages: Record<string,Chapter> = {
    league: ["BinBin", "League seasons", "rack", "Compare teams", "/team/compare?source=frame"],
    "beer-league": ["A.B.C.", "League night", "rack", "Compare teams", "/team/compare?source=api"],
    player: ["Directory", "Players", "ball", "Leaderboard", "/player/leaderboard"],
    "player/compare": ["Players", "Head to head", "duel", "Team compare", "/team/compare"],
    "team/compare": ["Teams", "Head to head", "duel", "Player compare", "/player/compare"],
    "player/leaderboard": ["Players", "Top scores", "cup", "Compare players", "/player/compare"],
    "player/handicap": ["Scoring", "Handicap Guide", "graph", "Series Chase", "/score-utils"],
    studio: ["Stat Lab", "Performance trends", "graph", "Players", "/player"],
    practice: ["Frame by frame", "Practice", "ball", "Series Chase", "/score-utils"],
    "score-utils": ["Scoring", "Chase a target", "graph", "Practice", "/practice"],
    "pinfall-input": ["Score entry", "Pinfall Data Input", "rack", "Practice", "/practice"],
    settings: ["The Boom Board", "Settings", "palette", "Home", "/"],
};

export function chapterFor(path:string):Chapter {
    const key = path.replace(/^\/|\/$/g,"");
    if (Object.prototype.hasOwnProperty.call(pages,key)) return pages[key];
    if (key.startsWith("league/")) return ["BinBin","Match night","rack","Leagues","/league"];
    if (key.startsWith("player/")) {
        const id = key.slice(7);
        return ["Player stats","Bowler profile","ball","Stat Lab","/studio/"+(id.startsWith("api-")?"archive/":"binbin/")+id];
    }
    if (key.startsWith("studio/")) return pages.studio;
    return ["The Boom Board","Out of bounds","ball","Home","/"];
}

function Trophy() {
    const id = useId();
    const metal = "url(#"+id+")";
    return <svg className="story-cup" viewBox="0 0 240 230" aria-hidden="true">
        <defs>
            <linearGradient id={id}>
                <stop stopColor="currentColor" stopOpacity=".45"/>
                <stop offset=".17" stopColor="currentColor"/>
                <stop offset=".32" stopColor="white"/>
                <stop offset=".48" stopColor="currentColor"/>
                <stop offset=".74" stopColor="currentColor" stopOpacity=".45"/>
                <stop offset=".92" stopColor="currentColor"/>
                <stop offset="1" stopColor="white"/>
            </linearGradient>
        </defs>
        <path d="M65 42H18Q18 108 90 116M175 42H222Q222 108 150 116" fill="none" stroke={metal} strokeWidth="12" strokeLinejoin="round"/>
        <path fill={metal} d="M48 22Q52 127 108 143Q116 174 84 186H156Q124 174 132 143Q188 127 192 22Z"/>
        <ellipse cx="120" cy="22" rx="72" ry="10" fill="var(--scene-deep)" stroke={metal} strokeWidth="5"/>
        <path d="M120 49L129 68L150 71L135 86L139 107L120 97L101 107L105 86L90 71L111 68Z" fill="var(--scene-deep)"/>
        <rect x="68" y="186" width="104" height="24" rx="5" fill={metal}/>
        <rect x="58" y="210" width="124" height="8" rx="4" fill={metal}/>
    </svg>;
}

function ArtPanel({art}:{art:Art}) {
    if (art === "rack") return <PinRack strike/>;
    if (art === "cup") return <Trophy/>;
    if (art === "palette") return <div className="story-palette">{["#2997ff","#66caff","#d76955","#199878","#ddfb44","#af2339","#ff862f"].map(color=>
        <span key={color} style={{backgroundColor:color}}/>)}</div>;
    if (art === "graph") return <svg className="story-chart" viewBox="0 0 400 200" fill="none">
        {[40,80,120,160].map(y=><path key={y} d={"M10 "+y+"h380"} stroke="currentColor" opacity=".13"/>)}
        <path d="M10 166L84 86L145 117L210 58L279 88L387 16" pathLength="1" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
        <path d="M10 122L84 138L145 82L210 112L279 61L387 90" pathLength="1" stroke="white" opacity=".7" strokeWidth="4" strokeLinecap="round"/>
    </svg>;
    return <>{art==="duel" && <div className="story-rival"/>}<div className="story-orb"/></>;
}

// Only one route header is visible. Reattach its canvas instead of compiling
// shaders on each visit. A lost context is replaced on the next mount.
function createOrb() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 480;
    const renderer = seasonBall(canvas);
    if (!renderer) return;
    canvas.addEventListener("webglcontextlost", () => {
        if (cachedOrb?.canvas === canvas) cachedOrb = undefined;
        canvas.remove();
    }, {once:true});
    return {canvas, renderer};
}
let cachedOrb: ReturnType<typeof createOrb>;

// Keep the score editor and filters stationary. The canvas is decorative and
// only draws while its chapter is on screen, including on reverse scroll.
function useSceneMotion(path:string) {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(()=>{
        const scene = ref.current;
        if (!scene || typeof ResizeObserver === "undefined") return;
        const host = scene.querySelector(".story-orb");
        let ball:ReturnType<typeof seasonBall>;
        let attempted = false;
        const stop = followScroll(scene, () => {
            const {top, height} = scene.getBoundingClientRect();
            if (!height || top + height < 0 || top > window.innerHeight) return null;
            const start = Math.min(115, window.innerHeight * .18);
            return Math.max(0, Math.min(1, (start - top) / (height + start)));
        }, p => {
            scene.style.setProperty("--travel",String(p));
            if (host && !attempted) {
                attempted = true;
                cachedOrb ??= createOrb();
                if (cachedOrb) {
                    host.appendChild(cachedOrb.canvas);
                    ball = cachedOrb.renderer;
                }
            }
            if (scene.dataset.art === "rack") {
                const {x,y,scale,turn} = rackMotion(p);
                scene.style.setProperty("--shot", `translate(${x}px,${y}px) scale(${scale})`);
                scene.style.setProperty("--rack-roll", turn + "rad");
            } else if (host) {
                const {x,turn} = strikeMotion(p);
                scene.style.setProperty("--drift", (x-207) + "%");
                scene.style.setProperty("--roll", turn + "rad");
                ball?.paint(turn);
            }
        });
        return () => {
            stop();
            if (host && cachedOrb?.canvas.parentNode === host) cachedOrb.canvas.remove();
        };
    },[path]);
    return ref;
}

export default function PageScene({path}:{path:string}) {
    const [label,title,art,action,href] = chapterFor(path);
    const ref = useSceneMotion(path);
    const compact = ["/practice","/score-utils","/settings","/pinfall-input"].includes(path);
    return <div key={path} className="page-scene" ref={ref} data-short={compact} data-art={art}>
        <div className="scene-intro">
            <div className="scene-caption">
                <span>{label}</span>
                <strong>{title}</strong>
                <Link to={href} className="scene-action">{action} <ArrowRight aria-hidden="true"/></Link>
            </div>
            <div className="scene-art" aria-hidden="true"><MotionRings/><ArtPanel art={art}/></div>
        </div>
    </div>;
}
