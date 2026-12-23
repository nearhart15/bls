import type {ReactNode} from "react";
import "../../../sass/feedback.scss";
export const COLOR_A = "var(--bls-compare-a)";
export const COLOR_B = "var(--bls-compare-b)";

// Compare the two actual values on a shared zero baseline, including zero handicaps.
export function PairBars({a, b, lower = false}: {a: number | null; b: number | null; lower?: boolean}) {
    if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b) || a < 0 || b < 0) {
        return <small>Comparison unavailable</small>;
    }
    const scale = Math.max(1, a, b);
    const gap = a - b;
    const difference = new Intl.NumberFormat("en-US", {maximumFractionDigits: 2, signDisplay: "always"});
    return <div className="bb-pair">
        <div aria-hidden="true">{[a, b].map((value, i) => <div key={i}>
            <i style={{background: i ? COLOR_B : COLOR_A, transform: "scaleX(" + value / scale + ")"}}/>
        </div>)}</div>
        <small>{gap === 0 ? "Tie" : "A − B " + (Math.abs(gap) < .01 ? (gap > 0 ? "+<0.01" : "−<0.01") : difference.format(gap))}
            {" · "}{lower ? "Lower" : "Higher"} is better</small>
    </div>;
}

export function ComparisonBar({label,valueA,valueB,format,lowerIsBetter=false}: {
    label:string;valueA:number|null;valueB:number|null;format:(value:number|null)=>string;lowerIsBetter?:boolean;paired?:boolean;
}) {
    const a=valueA??0,b=valueB??0;
    const leader=valueA==null||valueB==null||a===b?"tie":(lowerIsBetter?a<b:a>b)?"a":"b";
    return <div className="bls-fifa-row"><div className="bls-fifa-row-label">{label}</div><div className="bls-fifa-row-trackline">
        <span className={`bls-fifa-val${leader==="a"?" is-lead":""}`} style={{color:COLOR_A}}>A {format(valueA)}</span>
        <PairBars a={valueA} b={valueB} lower={lowerIsBetter}/>
        <span className={`bls-fifa-val${leader==="b"?" is-lead":""}`} style={{color:COLOR_B}}>B {format(valueB)}</span>
    </div></div>;
}

export function ComparisonCard({side,badge,name,metadata,children}:{side:"a"|"b";badge:ReactNode;name:ReactNode;metadata:ReactNode;children:ReactNode}) {
    const color=side==="a"?COLOR_A:COLOR_B;
    return <div className={`bls-fifa-pcard bls-fifa-pcard-${side}`} style={{borderColor:color}}>
        <div className="bls-fifa-pcard-badge" style={{borderColor:color,color}}>{badge}</div>
        <div className="bls-fifa-pcard-body"><div className="bls-fifa-pcard-name" style={{color}}>{name}</div><div className="bls-fifa-pcard-meta">{metadata}</div>{children}</div>
    </div>;
}

export function ComparisonTabs<Key extends string>({tabs,active,onChange}:{tabs:[Key,string][];active:Key;onChange:(key:Key)=>void}) {
    return <div className="bls-fifa-tabs" role="tablist">{tabs.map(([id,label])=><button key={id} type="button" role="tab" aria-selected={active===id} className={`bls-fifa-tab${active===id?" is-active":""}`} onClick={()=>{onChange(id);}}>{label}</button>)}</div>;
}
