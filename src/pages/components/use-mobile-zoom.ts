import {useLayoutEffect, useRef} from "react";

// Pinch zoom scales the layout viewport, including position:fixed elements.
// Align both bars to the visible viewport and cancel only their magnification.
export function useMobileZoom() {
    const app = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const viewport = window.visualViewport;
        const root = app.current;
        if (!root || !viewport) return;

        let previous = "";
        function reset() {
            previous = "";
            if (!root?.hasAttribute("data-zoomed")) return;
            root.removeAttribute("data-zoomed");
            for (const key of ["scale", "x", "top", "bottom", "height"]) {
                root.style.removeProperty("--zoom-" + key);
            }
        }
        const update = () => {
            if (viewport.scale <= 1 || window.innerWidth >= 992) {
                reset();
                return;
            }
            const {offsetLeft, offsetTop, width, height, scale} = viewport;
            // Pinching can deliver both resize and scroll for the same position.
            const position = [offsetLeft, offsetTop, width, height, scale, window.innerWidth, window.innerHeight].join(",");
            if (position === previous) return;
            previous = position;
            const layout = document.documentElement;
            const x = offsetLeft + (width - layout.clientWidth) / 2;
            const bottom = offsetTop + height - layout.clientHeight;
            if (!root.hasAttribute("data-zoomed")) root.setAttribute("data-zoomed", "");
            root.style.setProperty("--zoom-scale", String(1 / scale));
            root.style.setProperty("--zoom-x", x + "px");
            root.style.setProperty("--zoom-top", offsetTop + "px");
            root.style.setProperty("--zoom-bottom", bottom + "px");
            root.style.setProperty("--zoom-height", height * scale + "px");
        };
        update();
        viewport.addEventListener("resize", update);
        viewport.addEventListener("scroll", update);
        window.addEventListener("resize", update);
        return () => {
            viewport.removeEventListener("resize", update);
            viewport.removeEventListener("scroll", update);
            window.removeEventListener("resize", update);
            reset();
        };
    }, []);
    return app;
}
