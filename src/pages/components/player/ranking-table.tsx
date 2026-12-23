import {TeamLogo} from "../team-logo";
import {competitionRanks} from "../../../data/player/ranking";
import {motionEnabled} from "../motion";
import {useLayoutEffect, useRef, useState, type ReactNode} from "react";
import {Table} from "react-bootstrap";

export function RankingTable<Row>({rows,score,rowKey,renderName,teamName,games,value,valueLabel,compact=false,emptyMessage="No bowlers match the filters."}:{
    score?:(row:Row)=>number; games?:(row:Row)=>number;rows:Row[];rowKey:(row:Row)=>string;renderName:(row:Row)=>ReactNode;teamName:(row:Row)=>string;value:(row:Row)=>ReactNode;valueLabel:string;compact?:boolean;emptyMessage?:string;
}) {
    const [reverse, setReverse] = useState(false);
    const body = useRef<HTMLTableSectionElement>(null);
    const positions = useRef(new Map<HTMLTableRowElement, number>());
    function changeDirection() {
        const table = body.current;
        positions.current.clear();
        if (table && motionEnabled() && window.innerWidth >= 992 && table.rows.length <= 10 &&
            !table.contains(document.activeElement) && new Set(rows.map(rowKey)).size === rows.length) {
            for (const row of table.rows) {
                const box = row.getBoundingClientRect();
                if (box.top >= 0 && box.bottom <= window.innerHeight) positions.current.set(row, box.top);
            }
        }
        setReverse(!reverse);
    }
    useLayoutEffect(() => {
        for (const [row, before] of positions.current) {
            const box = row.getBoundingClientRect();
            if (box.top === before || box.top < 0 || box.bottom > window.innerHeight) continue;
            row.animate?.([{transform: "translateY(" + (before - box.top) + "px)"}, {transform: "none"}],
                {duration: 180, easing: "ease-out"});
        }
        positions.current.clear();
    }, [reverse]);
    const sortable = compact && rows.length > 1 && rows.length <= 10;
    const ranks = score && competitionRanks(rows, score);
    const ordered = sortable && reverse ? [...rows].reverse() : rows;
    return <div className="table-responsive"><Table size={compact?"sm":undefined} className="mb-0 align-middle"><thead><tr><th>#</th><th>Bowler</th><th>Team</th>{games && <th>Games</th>}<th className="text-end" aria-sort={sortable ? reverse ? "ascending" : "descending" : undefined}>
        {sortable ? <button type="button" className="bls-table-sort" onClick={changeDirection}>{valueLabel}<span className="bb-sort" aria-hidden>↑</span></button> : valueLabel}
    </th></tr></thead><tbody ref={body}>
        {rows.length===0&&<tr><td colSpan={games ? 5 : 4} className="text-center py-4">{emptyMessage}</td></tr>}
        {ordered.map((row,index)=><tr key={rowKey(row)}><td>{ranks?.[ordered === rows ? index : rows.length - index - 1] ?? (ordered === rows ? index + 1 : rows.length - index)}</td><td>{renderName(row)}</td><td><TeamLogo name={teamName(row)}/>{teamName(row)}</td>{games && <td>{games(row)}</td>}<td className="text-end fw-semibold">{value(row)}</td></tr>)}
    </tbody></Table></div>;
}
