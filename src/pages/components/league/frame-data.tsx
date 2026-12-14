import {useReplay} from "../replay";
import {playAccent} from "../motion";
import type {CSSProperties} from "react";
import type {Frame, ScoreLabel} from "../../../data/league/league-matchup";
import "../../../sass/frame-data-responsive.scss";

interface FrameEvent {
    description: string;
    style: CSSProperties;
    selected?: boolean;
    onClick: () => void;
}
interface FrameStripProps {
    frames: Frame[];
    highlight?: number;
    eventFor?: (frame: Frame) => FrameEvent | undefined;
}

const descriptions = {X: "Strike", "/": "Spare", S: "Split", F: "Foul", "-": "Miss", A: "Absent"};

function markName([pins, label]: [number, ScoreLabel?]) {
    return label === "S" ? String(pins) + " split" : label ? descriptions[label] : String(pins);
}

export function FrameLegend() {
    return <div className="bb-frame-legend">
        <span><b data-mark="X">X</b> Strike</span>
        <span><b data-mark="/">/</b> Spare</span>
        <span><b data-mark="S" aria-hidden="true" /> Split</span>
        <span><b>–</b> Miss</span>
    </div>;
}

/** Render the scorer's marks and running totals as recorded, including bonus balls. */
export function FrameStrip({frames, eventFor, highlight}: FrameStripProps) {
    return <div className="bb-frame-strip">
        {frames.map(frame => {
            const event = eventFor?.(frame);
            const balls = frame.ballScores.slice(0, frame.number === 10 ? 3 : 2);
            const kind = balls[0]?.[1] === "X" ? "strike" : balls[1]?.[1] === "/" ? "spare" : undefined;
            const label = "Frame " + frame.number + ", " + balls.map(markName).join(", ") + ", running score " + frame.cumulativeScore;
            const content = <>
                <span className="bb-frame-number">{frame.number}</span>
                <span className="bb-frame-marks">
                    {balls.map(([pins, mark], i) => <span key={i} data-mark={mark}>{mark === "S" ? pins : mark ?? pins}</span>)}
                </span>
                <span className="bb-frame-total">{frame.cumulativeScore}</span>
            </>;
            return event
                ? <button type="button" className="bb-frame-cell has-attributes" data-kind={kind} key={frame.number}
                    data-selected={event.selected} style={event.style} aria-label={label + ", " + event.description} onClick={click => {
                        event.onClick();
                        playAccent(click.currentTarget.querySelector(".bb-frame-accent"));
                    }}>
                    {content}
                    <span aria-hidden="true" className="bb-frame-accent" data-split={balls.some(ball => ball[1] === "S")}/>
                </button>
                : <div role="group" data-replay={highlight === frame.number} className="bb-frame-cell" data-kind={kind} key={frame.number} aria-label={label}>{content}</div>;
        })}
    </div>;
}

export function RecordedGame({frames, score}: {frames: Frame[]; score: number}) {
    const {step, controls} = useReplay(10, 820);
    const complete = frames.length === 10 && frames[9].cumulativeScore === score && frames.every((frame, i) => {
        const balls = frame.ballScores;
        const strike = balls[0]?.[1] === "X";
        const required = i === 9 ? (strike || balls[1]?.[1] === "/" ? 3 : 2) : strike ? 1 : 2;
        return frame.number === i + 1 && Number.isFinite(frame.cumulativeScore) && balls.length >= required &&
            balls.every(([pins, mark]) => Number.isFinite(pins) && mark !== "A");
    });
    if (!complete) return <><FrameStrip frames={frames}/><small>Replay needs a complete scorecard.</small></>;
    const current = frames[step - 1];
    // Only consecutive first-ball strikes in numbered frames count here, never fill balls.
    const turkey = step >= 3 && frames.slice(step - 3, step).every(frame => frame.ballScores[0][1] === "X");
    const perfect = step === 10 && score === 300 && frames.every(frame => frame.ballScores[0][1] === "X")
        && frames[9].ballScores.every(ball => ball[1] === "X");
    return <>
        <FrameStrip frames={frames} highlight={step}/>
        {controls("Frame Replay")}
        {current && <div className="bb-recap-line" data-perfect={perfect}>
            <span aria-hidden="true" key={step} className="bb-roll">{step === 10 ? "✓" : current.ballScores[0][1] === "X" ? "×" : current.ballScores[1]?.[1] === "/" ? "/" : "●"}</span>
            Frame {step} · {current.ballScores.map(markName).join(", ")} · {current.cumulativeScore}
            {perfect ? " · Perfect game" : turkey ? " · Turkey" : ""}
        </div>}
    </>;
}
