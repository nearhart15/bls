import {useEffect, useState} from "react";
import {motionEnabled} from "./motion";
import "../../sass/replay.scss";

// One running recap per document. No timers or subscriptions before playback.
const startEvent = "bls-replay-start";
export function useReplay(count: number, interval: number) {
    const [step, setStep] = useState(0);
    const [paused, setPaused] = useState(false);
    const active = step > 0;
    const running = step > 0 && step < count;
    useEffect(() => {
        if (!active) return;
        const stop = () => { setStep(0); };
        const preference = new window.MutationObserver(() => {
            if (!motionEnabled()) setStep(count);
        });
        preference.observe(document.documentElement, {attributes: true, attributeFilter: ["data-motion"]});
        document.addEventListener(startEvent, stop);
        document.addEventListener("visibilitychange", stop);
        return () => {
            preference.disconnect();
            document.removeEventListener(startEvent, stop);
            document.removeEventListener("visibilitychange", stop);
        };
    }, [count, active]);
    useEffect(() => {
        if (!running || paused) return;
        const timer = window.setTimeout(() => { setStep(step + 1); }, interval);
        return () => { window.clearTimeout(timer); };
    }, [step, interval, running, paused]);

    function controls(label: string) {
        return <div className="bb-playback" role="group" aria-label={label}>
            <button type="button" disabled={running} onClick={() => {
                document.dispatchEvent(new window.Event(startEvent));
                setPaused(false);
                setStep(motionEnabled() ? 1 : count);
            }}>{label}</button>
            {running && <>
                <button type="button" onClick={() => { setPaused(!paused); }}>{paused ? "Resume" : "Pause"}</button>
                <button type="button" onClick={() => { setStep(count); }}>Skip to end</button>
            </>}
            {step > 0 && <button type="button" onClick={() => { setStep(0); }}>Stop</button>}
        </div>;
    }
    return {step, controls};
}
