import {TeamLogo} from "../team-logo";
import {useEffect, useRef} from "react";
import {ArrowDown, ChevronDown} from "react-bootstrap-icons";
import {seasonBall} from "./season-ball";
import "../../../sass/season-story.scss";

function ease(value: number) {
    const t = Math.min(1, Math.max(0,value));
    return t*t*(3-2*t);
}

export function storyFrame(progress: number) {
    const first = ease((progress-.04)/.39);
    const second = ease((progress-.54)/.39);
    const side = first - second;
    return {
        side,
        zoom: 1 + .38 * Math.sin(Math.PI*side) - .14*first + .2*second,
        turn: -3.7*first + 4.8*second - .55*progress,
        opacity: [1-ease((progress-.06)/.18),
            ease((progress-.23)/.19)*(1-ease((progress-.55)/.18)), ease((progress-.73)/.19)]
    };
}

interface Props {
    name: string;
    team: string;
    average: string;
    games: number;
    highGame: number;
    highSeries: number;
}

export default function SeasonStory({name, team, average, games, highGame, highSeries}:Props) {
    const track = useRef<HTMLDivElement>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const root = track.current, surface = canvas.current;
        if (!root || !surface) return;
        const stage = root.querySelector<HTMLElement>(".season-stage")!;
        const panels = root.querySelectorAll<HTMLElement>(".season-chapter");
        let ball: ReturnType<typeof seasonBall>;
        let attempted = false, frame = 0, last = -1;
        function draw() {
            frame = 0;
            if (!root || !surface || !root.offsetHeight) return;
            const rect = root.getBoundingClientRect();
            if (rect.bottom < 0 || rect.top > window.innerHeight) return;
            const top = parseFloat(getComputedStyle(stage).top) || 0;
            const progress = Math.min(1,Math.max(0,(top-rect.top)/Math.max(1,rect.height-stage.offsetHeight)));
            if (last === progress) return;
            last = progress;
            const {side,zoom,turn,opacity} = storyFrame(progress);
            stage.style.setProperty("--side", String(side));
            stage.style.setProperty("--zoom", String(zoom));
            stage.style.setProperty("--turn", turn+"rad");
            stage.style.setProperty("--progress", String(progress));
            panels.forEach((panel,i) => {
                panel.style.opacity = String(opacity[i]);
                panel.style.transform = "translateY(" + (1-opacity[i])*32 + "px)";
            });
            if (!attempted) {
                attempted = true;
                ball = seasonBall(surface);
            }
            ball?.paint(turn);
        }
        function queue() {
            if (!frame) frame = requestAnimationFrame(draw);
        }
        if (typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(queue);
        observer.observe(root);
        window.addEventListener("scroll",queue,{passive:true});
        window.addEventListener("resize",queue);
        queue();
        return () => {
            observer.disconnect();
            window.removeEventListener("scroll",queue);
            window.removeEventListener("resize",queue);
            cancelAnimationFrame(frame);
            ball?.dispose();
        };
    },[]);
    function skip() {
        const target = track.current?.nextElementSibling;
        if (target instanceof HTMLElement) {
            target.focus({preventScroll:true});
            target.scrollIntoView({block:"start",behavior:"instant"});
        }
    }
    return <div className="season-track" ref={track}>
        <div className="season-stage">
            <div className="season-orbit" aria-hidden="true">
                <div className="season-resin"><canvas ref={canvas} width="720" height="720"/></div>
            </div>
            <div className="season-copy" aria-hidden="true">
                <div className="season-chapter">
                    <span><TeamLogo name={team} compact/>{team || "Season highlights"}</span>
                    <strong className={name.length>12?"wide-name":""}>{name}</strong>
                    <p><b>{average}</b> average across {games} {games===1?"game":"games"}</p>
                </div>
                <div className="season-chapter">
                    <span>High game</span><strong>{highGame}</strong>
                    <p>{highGame===300?"A perfect game.":(300-highGame)+" pins from a perfect game."}</p>
                </div>
                <div className="season-chapter">
                    <span>High series</span><strong>{highSeries}</strong>
                    <p>Your best series this season.</p>
                </div>
            </div>
            <div className="season-controls">
                <span aria-hidden="true"><ChevronDown/> Scroll to explore</span>
                <i aria-hidden="true"/>
                <button type="button" onClick={skip}>Skip to scores <ArrowDown/></button>
            </div>
        </div>
    </div>;
}
