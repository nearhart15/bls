import {strikeMotion} from "../strike-motion";
import {followScroll} from "../follow-scroll";
import {TeamLogo} from "../team-logo";
import MotionRings from "../motion-rings";
import {useEffect, useRef} from "react";
import {ArrowDown, ChevronDown} from "react-bootstrap-icons";
import {seasonBall} from "./season-ball";
import type {BallArtwork} from "../ball-catalog";
import PrimaryBallImage from "../primary-ball-image";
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
        turn: strikeMotion(2*progress).turn,
        opacity: [1-ease((progress-.06)/.23),
            ease((progress-.20)/.23)*(1-ease((progress-.55)/.23)), ease((progress-.69)/.23)]
    };
}

interface Props {
    name: string;
    team: string;
    average: string;
    games: number;
    highGame: number;
    highSeries: number;
    artwork?: BallArtwork;
}

export default function SeasonStory({name, team, average, games, highGame, highSeries, artwork}:Props) {
    const track = useRef<HTMLDivElement>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const photo = artwork?.src;
    useEffect(() => {
        const root = track.current, surface = canvas.current;
        if (!root) return;
        const stage = root.querySelector<HTMLElement>(".season-stage")!;
        const panels = root.querySelectorAll<HTMLElement>(".season-chapter");
        let ball: ReturnType<typeof seasonBall>;
        let attempted = false;
        if (typeof ResizeObserver === "undefined") return;
        const stop = followScroll(root, () => {
            const rect = root.getBoundingClientRect();
            if (!rect.height || rect.bottom < 0 || rect.top > window.innerHeight) return null;
            const top = parseFloat(getComputedStyle(stage).top) || 0;
            return Math.min(1, Math.max(0, (top - rect.top) / Math.max(1, rect.height - stage.offsetHeight)));
        }, progress => {
            const {side,zoom,turn,opacity} = storyFrame(progress);
            stage.style.setProperty("--side", String(side));
            stage.style.setProperty("--zoom", String(zoom));
            stage.style.setProperty("--turn", turn+"rad");
            stage.style.setProperty("--progress", String(progress));
            panels.forEach((panel,i) => {
                panel.style.opacity = String(opacity[i]);
                const distance = 1 - opacity[i];
                panel.style.transform = "perspective(800px) translateY(" + distance*46 + "px) rotateX(" + distance*28 + "deg)";
            });
            if (!attempted && surface && !photo) {
                attempted = true;
                ball = seasonBall(surface);
            }
            ball?.paint(turn);
        });
        return () => {
            stop();
            ball?.dispose();
        };
    },[photo]);
    function skip() {
        const target = track.current?.nextElementSibling;
        if (target instanceof HTMLElement) {
            target.focus({preventScroll:true});
            target.scrollIntoView({block:"start",behavior:"instant"});
        }
    }
    return <div className="season-track" ref={track}>
        <div className="season-stage">
            <div className={"season-orbit" + (artwork ? " has-primary-ball" : "")} aria-hidden="true">
                <MotionRings/>
                <div className="season-resin">{artwork ? <PrimaryBallImage artwork={artwork}/> : <canvas ref={canvas} width="720" height="720"/>}</div>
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
