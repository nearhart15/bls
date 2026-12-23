import type {ReactNode} from "react";
import {normalizedTeamName} from "../../data/league/league-comparison";
import "../../sass/team-logo.scss";

const ink = "#151829", cream = "#fff6dc", gold = "#ffca49", coral = "#ff6542";
const mint = "#41dfbb", blue = "#5ebeff", pink = "#ff8bbe", violet = "#b199ff";

function ball(x: number, y: number, r: number) {
    return <g transform={`translate(${x} ${y}) scale(${r / 10})`} fill={cream} stroke="none">
        <circle r="10" fill={ink}/>
        <circle cx="-4" cy="-3" r="1.6"/><circle cx="1" cy="-5" r="1.6"/><circle cy="0" r="1.6"/>
    </g>;
}

const pin = <><path d="M20 39C12 28 23 22 20 15C16 5 32 5 28 15C25 22 36 28 28 39Z"/>
    <path stroke={coral} strokeWidth="4" d="M22 19H26"/></>;
const flame = <path fill={gold} d="M24 41Q4 36 13 17L18 23Q24 16 21 6Q32 9 31 22L36 16Q45 35 24 41Z"/>;
const burst = <path fill={gold} d="M24 4L29 14L41 9L36 22L45 28L33 31L32 43L22 35L11 41L13 29L4 22L16 18L13 8L22 14Z"/>;
const eyes = <path fill="none" strokeWidth="4" d="M16 22L20 24M32 22L28 24"/>;
const bolt = <path fill={gold} d="M27 6L10 27H22L19 42L38 19H26Z"/>;
const turkey = <><path d="M21 36Q2 29 9 19L15 20Q11 8 20 12Q24 2 29 12Q39 9 34 20Q46 16 37 31L28 37Z"/>
    <path fill={coral} d="M16 37L21 25Q16 16 25 16Q31 16 29 22L36 25L28 27L32 37Z"/></>;
const wave = <path fill="none" stroke={cream} strokeWidth="4" d="M9 30Q14 25 19 30T29 30T39 30M14 37Q18 33 23 37T34 36"/>;
const glass = <><path d="M10 15H38L33 37H15Z"/><path fill="#cf6922" d="M12 22L36 24L33 37H15Z"/>
    <path d="M18 23L24 18L30 24L24 30Z"/></>;

// The field color and illustration stay together across divisions and seasons.
function mark(id: string, color: string, icon: ReactNode): [string, [string, ReactNode]] {
    return [id, [color, icon]];
}

const marks = new Map([
    mark("weresizzlen", coral, <>{flame}<path fill={coral} d="M24 37Q15 35 25 23Q35 34 24 37Z"/></>),
    mark("ladsofleisure", blue, <><path d="M7 23Q20 4 38 21L9 26ZM23 24L28 37"/><path d="M11 31Q23 37 37 29L30 38H17Z" fill={gold}/></>),
    mark("pintourage", gold, <><path d="M30 19H40V31H30"/><path fill="#f59123" d="M11 16H33V38H11Z"/><path d="M10 19Q5 11 16 12Q21 3 28 11Q39 10 34 19H22V26H16V19Z"/><path d="M26 25V32"/></>),
    mark("strykettes", pink, <><path d="M24 6L29 18L42 19L32 28L35 41L24 34L13 41L16 28L6 19L19 18Z"/>{ball(24,24,7)}</>),
    mark("shitabrick", coral, <><path d="M8 14H40V34H8Z" fill="#ffab70"/><path d="M8 24H40M24 14V24M16 24V34M32 24V34"/></>),
    mark("gutterbutter", mint, <><path d="M6 30H42L35 36H13Z"/><path fill={gold} d="M10 30V18L29 12L37 18V30ZM10 18L28 21L37 18M28 21V30"/></>),
    mark("keepit100", gold, "100"),
    mark("porkmissiles", pink, <><path d="M12 24L10 14L20 16Q29 8 39 9Q40 20 32 28L34 38L24 35Z"/><path fill={pink} d="M18 30L7 40L11 27Z"/><ellipse cx="28" cy="20" rx="7" ry="5" fill={pink}/><path d="M26 20H26.2M30 20H30.2"/></>),
    mark("justsplitonit", blue, <><g transform="translate(-7 0) rotate(-20 24 24)">{pin}</g><g transform="translate(7 0) rotate(20 24 24)">{pin}</g>{ball(24,32,8)}</>),
    mark("diamonddogs", mint, <><path d="M7 18L15 10H33L41 18L24 40ZM7 18H41M24 40L17 18L24 10L31 18Z"/></>),
    mark("turkeyclub", coral, turkey),
    mark("gr8ballsoffire", coral, <>{flame}{ball(24,29,10)}<path stroke={cream} fill="none" d="M24 29C14 25 33 20 24 29C14 36 34 36 24 29Z"/></>),
    mark("itchy", mint, <path d="M9 34L19 10L15 32ZM18 38L29 9L25 34ZM28 38L38 14L34 34Z"/>),
    mark("trashpandas", violet, <><path d="M9 25Q3 5 19 14H29Q44 6 39 25Q38 35 24 39Q10 36 9 25Z"/><path fill={ink} d="M10 23Q14 18 24 22Q34 18 38 23Q34 34 24 28Q15 34 10 23Z"/><path stroke={cream} d="M16 24L19 25M32 24L29 25"/><path d="M22 33H26"/></>),
    mark("thealleycats", gold, <><path fill={ink} d="M10 10L20 17H28L38 10L37 31L24 39L11 31Z"/><path stroke={mint} d="M15 23L20 25M33 23L28 25"/><path stroke={cream} d="M23 31H25"/></>),
    mark("inconsistentlyconsistent", mint, <path fill="none" strokeWidth="4" d="M7 25H14L19 12L25 37L31 18L35 25H41"/>),
    mark("bourbonachiever", gold, <>{glass}<path d="M12 15L11 9L19 12L24 6L29 12L37 9L36 15Z"/></>),
    mark("pinsgoboom", coral, <>{burst}<g transform="rotate(24 24 24)">{pin}</g></>),
    mark("dirtyturkeys", mint, <>{turkey}<path fill={ink} d="M15 17L31 20L28 24L20 22Z"/></>),
    mark("2fingerssometimes3", blue, <path d="M18 38L10 26Q9 21 15 22L19 26L15 12Q15 6 21 10L24 20L28 10Q34 6 34 13L31 23Q40 24 32 37Z"/>),
    mark("dammitfiser", coral, <><path d="M19 9H29L26 28H22Z"/><circle cx="24" cy="35" r="4"/></>),
    mark("captivespare", blue, <>{pin}<path d="M11 13V35M37 13V35M9 16H39M9 32H39"/></>),
    mark("hookersandbowl", mint, <><path strokeWidth="4" d="M30 11V29C30 44 11 40 11 28V22L17 27" fill="none"/>{ball(30,15,9)}</>),
    mark("pinnjuice", gold, <><g transform="rotate(-20 24 24)">{pin}</g><path d="M15 22H36L32 39H19Z" fill={coral}/><path d="M29 28L34 13L39 12"/></>),
    mark("pinerdown", violet, <><g transform="translate(-5 0) rotate(90 24 30)">{pin}</g><path d="M20 7H28V16H35L24 26L13 16H20Z" fill={gold}/></>),
    mark("bowlandablintz", pink, <><path fill={gold} d="M8 31L29 11Q41 10 39 20L19 39Z"/><ellipse cx="14" cy="33" rx="7" ry="5" transform="rotate(35 14 33)"/><path d="M20 21L28 23L25 15"/></>),
    mark("irritablebowlsyndrome", mint, <><circle cx="24" cy="24" r="16" fill={coral}/>{eyes}<path d="M17 33Q24 26 31 33Z"/></>),
    mark("strikejuice", blue, <><path d="M14 11H34V37H14Z"/>{bolt}</>),
    mark("cunth", pink, "CT"),
    mark("saltygutterballs", blue, <>{ball(24,20,12)}{wave}</>),
    mark("badabing", violet, <><path d="M12 17L30 7L25 17L37 14L29 27L19 28Z" fill={gold}/>{ball(17,30,9)}<path d="M31 31L36 35M34 26H40"/></>),
    mark("splitonmyball", gold, <>{ball(24,24,16)}<path stroke={gold} strokeWidth="4" fill="none" d="M28 7L20 23H29L20 41"/></>),
    mark("brutalpoodle", pink, <><path d="M12 25C3 38 19 41 18 32H30C30 42 45 37 36 25Q24 10 12 25Z"/><path d="M14 16H34L30 35L24 39L18 35Z"/><path d="M13 19Q5 10 17 11Q24 2 31 11Q43 10 35 19Z"/>{eyes}<path d="M22 31H26"/></>),
    mark("team34", blue, "34"),
    mark("gremoryhouse", violet, <><path fill={ink} d="M10 35V15L16 8L21 15L24 11L27 15L32 8L38 15V35Z"/><path fill={gold} d="M19 36V27Q24 17 29 27V36Z"/><path stroke={cream} d="M16 17V20M32 17V20"/></>),
    mark("highrollers", mint, <><path d="M9 10L18 17L24 7L30 17L39 10L35 25H13Z" fill={gold}/>{ball(24,29,12)}</>),
    mark("thevintagestrikers", gold, <><path d="M7 16H41M6 23H42M9 30H39" strokeWidth="5" stroke={coral}/>{pin}</>),
    mark("turkeygoblins", mint, <><path d="M14 28L5 15L17 19L24 9L31 19L43 15L34 28L24 39Z"/>{eyes}<path d="M19 29H29L24 35Z" fill={gold}/></>),
    mark("ballsdeep", blue, <>{ball(24,28,13)}<g transform="translate(0 -12)">{wave}</g></>),
    mark("whiskeytangofoxtrot", coral, <><path d="M8 9L24 17L40 9L36 30L24 40L12 30Z"/><path fill="#f28c20" d="M8 9L24 17L40 9L24 32Z"/>{eyes}<path d="M22 34H26"/></>),
    mark("ninenine", gold, "99"),
    mark("team36", pink, "36"),
]);

const aliases = new Map([
    ["hookersbowl", "hookersandbowl"], ["saltygutterbal", "saltygutterballs"],
    ["gr8ballsoffir", "gr8ballsoffire"],
]);

const placeholders = new Set(["substitute", "substitutes", "team", "vacantteam", "opponenttbd", "opponenttobedetermined", "absentteam"]);

export function TeamLogo({name, compact = false}: {name?: string | null; compact?: boolean}) {
    if (!name) return null;
    const key = normalizedTeamName(name);
    if (!key || placeholders.has(key) || /^(absent team|team name unavailable) \(/i.test(name)) return null;
    const id = aliases.get(key) ?? key;
    const mark = marks.get(id);
    const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase();
    const [color, icon] = mark ?? [blue, initials];
    return <span className={compact ? "team-logo team-logo-small" : "team-logo"} aria-hidden="true" data-team={mark ? id : undefined}
        data-letters={typeof icon === "string" ? icon : undefined} style={{backgroundColor: color}}>
        {typeof icon !== "string" && <svg viewBox="0 0 48 48" fill={cream} stroke={ink} strokeWidth="3"
            strokeLinejoin="round" strokeLinecap="round">{icon}</svg>}
    </span>;
}
