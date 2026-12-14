import {useLayoutEffect, useState} from "react";

import {readStorage, writeStorage} from "./safe-storage";

export const choices = ["System", "Reduced", "Off"] as const;
type Motion = typeof choices[number];
const key = "bls-motion";

function readMotion(): Motion {
    const saved = readStorage(key);
    return choices.find(choice => choice === saved) ?? "System";
}

export function useMotion() {
    const [motion, setMotion] = useState(readMotion);
    useLayoutEffect(() => {
        const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
        const update = () => {
            document.documentElement.dataset.motion = motion === "System" && media?.matches ? "Reduced" : motion;
        };
        update();
        media?.addEventListener("change", update);
        return () => { media?.removeEventListener("change", update); };
    }, [motion]);

    function chooseMotion(value: Motion) {
        setMotion(value);
        writeStorage(key, value);
    }
    return {motion, chooseMotion};
}

export function motionEnabled() {
    return document.documentElement.dataset.motion === "System";
}

/** Restart only the decorative layer, keeping the focused control mounted. */
export function playAccent(element: Element | null) {
    if (!element || !motionEnabled()) return;
    element.classList.add("is-playing");
    const animation = element.getAnimations?.()[0];
    if (!animation) {
        element.classList.remove("is-playing");
        return;
    }
    animation.currentTime = 0;
    const cleanup = () => { element.classList.remove("is-playing"); };
    animation.onfinish = cleanup;
    animation.oncancel = cleanup;
}
