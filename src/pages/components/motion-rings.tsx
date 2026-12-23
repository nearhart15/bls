import "../../sass/motion-rings.scss";

// Separate groups let the marks and light trails spin at different speeds.
export default function MotionRings() {
    return <svg className="motion-rings" viewBox="-100 -100 200 200" aria-hidden="true" fill="none" stroke="currentColor">
        <g className="ring-dial">
            <circle r="89" opacity=".35" strokeWidth="4" strokeDasharray="1 5.99"/>
            <circle r="89" strokeWidth="7" strokeDasharray="1 68.9"/>
            <circle r="96" strokeWidth=".45" opacity=".45"/>
            <circle r="96" strokeWidth="2" strokeDasharray="52 156 18 377"/>
        </g>
        <g className="ring-trail" strokeLinecap="round">
            <circle r="79" opacity=".5" strokeWidth=".65"/>
            <circle r="79" strokeWidth="2" strokeDasharray="90 160 66 181"/>
            <circle cx="79" r="3" fill="white"/>
            <circle cx="-79" r="2" fill="currentColor"/>
            <circle r="72" opacity=".5" strokeDasharray="12 78.5"/>
        </g>
    </svg>;
}
