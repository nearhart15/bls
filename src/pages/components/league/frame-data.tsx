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
export function FrameStrip({frames, eventFor}: FrameStripProps) {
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
                : <div role="group" className="bb-frame-cell" data-kind={kind} key={frame.number} aria-label={label}>{content}</div>;
        })}
    </div>;
}
