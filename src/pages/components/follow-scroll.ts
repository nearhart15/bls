import {motionEnabled} from "./motion";

// Ease only the artwork. Scrolling and hit targets always follow the browser.
export function followScroll(node: HTMLElement, measure: () => number | null, paint: (value: number) => void) {
    let frame = 0;
    let dirty = true;
    let lastTime = 0;
    let current: number | null = null;
    let target = 0;

    function tick(time: number) {
        frame = 0;
        if (dirty) {
            dirty = false;
            const value = motionEnabled() ? measure() : null;
            if (value === null) {
                current = null;
                return;
            }
            target = value;
        }
        if (current === target) return;
        // A short exponential response keeps the same feel at 60 and 120 Hz.
        const elapsed = lastTime ? time - lastTime : 16;
        const next: number = current === null ? target : target + (current - target) * Math.exp(-elapsed / 42);
        current = Math.abs(target - next) < .0005 ? target : next;
        paint(current);
        lastTime = current === target ? 0 : time;
        if (current !== target) frame = requestAnimationFrame(tick);
    }
    function schedule() {
        dirty = true;
        if (!frame) frame = requestAnimationFrame(tick);
    }
    const observer = new ResizeObserver(schedule);
    observer.observe(node);
    window.addEventListener("scroll", schedule, {passive: true});
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
        observer.disconnect();
        window.removeEventListener("scroll", schedule);
        window.removeEventListener("resize", schedule);
        cancelAnimationFrame(frame);
    };
}
