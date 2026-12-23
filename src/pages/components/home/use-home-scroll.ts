import {useEffect, type RefObject} from "react";
import {motionEnabled} from "../motion";

// Timelines are based on layout boxes, never on the moving artwork inside them.
const scenes = [
    ".bls-profile-card", ".bb-home-hero", ".bb-home-card", ".bb-home-trend ol", ".division-focus", ".bb-home-latest dl",
    ".bb-home-division tbody tr", ".home-leagues", ".bls-shoutouts .card-header",
    ".bls-news-item", ".bls-news-item .rounded-3",
].join(",");

export function useHomeScroll(page: RefObject<HTMLDivElement | null>) {
    useEffect(() => {
        const root = page.current;
        if (!root || typeof ResizeObserver === "undefined") return;
        let frame = 0;
        let targets: HTMLElement[] = [];
        function render() {
            frame = 0;
            if (!motionEnabled()) return;
            const height = window.innerHeight;
            const positions = targets.map(node => node.getBoundingClientRect().top);
            const bounds = root?.getBoundingClientRect();
            if (bounds && root) {
                const progress = Math.max(0,Math.min(1,-bounds.top / Math.max(1,bounds.height-height)));
                root.style.setProperty("--read", String(progress));
                root.classList.toggle("past-top",bounds.top < -50);
            }
            targets.forEach((node, i) => {
                const progress = Math.min(1, Math.max(0, (height*.97 - positions[i]) / (height*.42)));
                const value = (progress * progress * (3 - 2 * progress)).toFixed(4);
                if (node.style.getPropertyValue("--in") !== value) node.style.setProperty("--in",value);
            });
        }
        function schedule() {
            if (!frame) frame = requestAnimationFrame(render);
        }
        function scan() {
            if (!root) return;
            targets = Array.from(root.querySelectorAll<HTMLElement>(scenes));
            schedule();
        }
        const changes = new MutationObserver(scan);
        changes.observe(root,{childList:true,subtree:true});
        changes.observe(document.documentElement,{attributes:true,attributeFilter:["data-motion"]});
        const sizes = new ResizeObserver(schedule);
        sizes.observe(root);
        scan();
        window.addEventListener("resize",schedule);
        window.addEventListener("scroll",schedule,{passive:true});
        return () => {
            cancelAnimationFrame(frame);
            changes.disconnect();
            sizes.disconnect();
            window.removeEventListener("resize",schedule);
            window.removeEventListener("scroll",schedule);
        };
    },[page]);
}
