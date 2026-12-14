import {motionEnabled, playAccent} from "../motion";

let pending: IntersectionObserver | undefined;

export function jumpToScoreboard() {
    pending?.disconnect();
    const scoreboard = document.getElementById("bls-current-week");
    if (!scoreboard) return;
    if (scoreboard instanceof window.HTMLDetailsElement) scoreboard.open = true;
    scoreboard.focus({preventScroll: true});
    const animate = motionEnabled();
    scoreboard.scrollIntoView({behavior: animate ? "smooth" : "instant", block: "start"});

    const stripe = scoreboard.querySelector(".bls-landing");
    if (!animate || !stripe) return;
    const reveal = () => {
        if (document.activeElement === scoreboard) playAccent(stripe);
    };
    if (typeof IntersectionObserver === "undefined") {
        reveal();
        return;
    }
    pending = new IntersectionObserver(([entry], observer) => {
        if (entry.isIntersecting) {
            observer.disconnect();
            reveal();
        }
    });
    const observer = pending;
    scoreboard.addEventListener("blur", () => { observer.disconnect(); }, {once: true});
    observer.observe(stripe);
}
