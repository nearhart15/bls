import {useId} from "react";

export default function PinRack() {
    const fill = useId();
    return <svg className="pin-rack" aria-hidden="true" viewBox="0 0 360 235">
        <defs>
            <linearGradient id={fill}>
                <stop stopColor="#516c96"/><stop offset=".18" stopColor="#d5e8ff"/>
                <stop offset=".38" stopColor="white"/><stop offset=".72" stopColor="#92aace"/>
                <stop offset=".95" stopColor="#263b62"/><stop offset="1" stopColor="#75b6ff"/>
            </linearGradient>
        </defs>
        {[-3, -1, 1, 3, -2, 0, 2, -1, 1, 0].map((lane,i) => {
            const row = i<4 ? 0 : i<7 ? 1 : i<9 ? 2 : 3;
            return <g key={i} transform={"translate("+(180+lane*39)+" "+(10+row*10)+") scale("+(.78+.07*row)+")"}>
                <g style={{transform:"translate(calc("+lane*26+"px * (1 - var(--in, 1))), calc("+(4-row)*-36+"px * (1 - var(--in, 1))))"}}>
                    <ellipse cy="181" rx="39" ry="7" fill="#010613" opacity=".66"/>
                    <path d="M-18 179Q-42 144-20 96Q-4 62-16 31C-31 -11 31 -11 16 31Q4 62 20 96Q42 144 18 179Q0 184-18 179" fill={"url(#"+fill+")"} stroke="#1a3153" strokeWidth="1.5"/>
                    <path d="M-13 43Q0 47 13 43L12 52Q0 56-12 52ZM-12 57Q0 61 12 57L13 66Q0 70-13 66Z" fill="#df1b3a"/>
                    <path d="M-20 138Q-20 121-13 108" stroke="white" strokeWidth="4" strokeLinecap="round" opacity=".64" fill="none"/>
                </g>
            </g>;
        })}
    </svg>;
}
