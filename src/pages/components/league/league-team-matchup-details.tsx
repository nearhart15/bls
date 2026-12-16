import {playedGame} from "../../../data/league/played-game";
/*
 * Copyright (c) 2025. Bindul Bhowmik
 * Dark mode / modern frame sheet © 2026
 */

import {type CSSProperties, type FC, createContext, use, useId, useMemo, useState} from "react";
import {createPortal} from "react-dom";
import {Row, Col, Badge, Table, Card, CardBody, CardFooter, Stack, ListGroup, ListGroupItem} from "react-bootstrap";
import {
    Dash,
    DashCircleDotted,
    ExclamationTriangle,
    Icon0CircleFill,
    Icon1Circle,
    Icon1CircleFill,
    Icon2Circle,
    Icon2CircleFill,
    Icon3Circle,
    Icon3CircleFill,
    Icon4Circle,
    Icon4CircleFill,
    Icon5Circle,
    Icon5CircleFill,
    Icon6Circle,
    Icon7Circle,
    Icon8Circle,
    Icon8CircleFill,
    Icon9Circle,
    Icon9CircleFill,
    type IconProps as BootstrapIconProps,
} from "react-bootstrap-icons";
import {Frame, type FrameAttributes, type LeagueMatchup, type ScoreLabel, TeamPlayerGameScore} from "../../../data/league/league-matchup";
import {TrackedLeagueTeam} from "../../../data/league/league-team-details";
import {type Breakpoint, BS_BP_SM, BS_BP_XS, isBreakpointSmallerThan} from "../ui-utils";
import {CollapsibleContainer} from "../collapsible-container";
import {useDesign} from "../theme";
import {FrameLegend, FrameStrip} from "./frame-data";

const iconMap = {
    Dash,
    DashCircleDotted,
    ExclamationTriangle,
    Icon0CircleFill,
    Icon1Circle,
    Icon1CircleFill,
    Icon2Circle,
    Icon2CircleFill,
    Icon3Circle,
    Icon3CircleFill,
    Icon4Circle,
    Icon4CircleFill,
    Icon5Circle,
    Icon5CircleFill,
    Icon6Circle,
    Icon7Circle,
    Icon8Circle,
    Icon8CircleFill,
    Icon9Circle,
    Icon9CircleFill,
} as const;
type IconName = keyof typeof iconMap;
interface IconProps extends BootstrapIconProps { iconName: IconName; }
export const Icon :FC<IconProps> = ({iconName, ...props}: IconProps) => {
    const BootstrapIcon = iconMap[iconName];
    return <BootstrapIcon {...props}/>;
}

interface FrameAttributeIconInfo { attribute: FrameAttributes; description: string; iconColor: string; iconName: IconName; }
const FrameAttributeIcons = new Map<FrameAttributes, FrameAttributeIconInfo>([
    ["Hung", {attribute: "Hung", description: "Got Hung!", iconColor: "#ff6b6b", iconName: "Icon0CircleFill"}],
    ["Star", {attribute: "Star", description: "Beer / Star Frame!", iconColor: "#a78bfa", iconName: "Icon1CircleFill"}],
    ["Gutter-Spare", {attribute: "Gutter-Spare", description: "Gutter - Spare!", iconColor: "#2dd4bf", iconName: "Icon2CircleFill"}],
    ["Turkey", {attribute: "Turkey", description: "Gobble Gobble... Turkey!", iconColor: "#fbbf24", iconName: "Icon3CircleFill"}],
    ["Split-Picked-Up", {attribute: "Split-Picked-Up", description: "Split 2 Spare!", iconColor: "#22d3ee", iconName: "Icon4CircleFill"}],
    ["Parking-Lot", {attribute: "Parking-Lot", description: "In the Parking Lot...", iconColor: "#f472b6", iconName: "Icon5CircleFill"}],
    ["Clean-Game", {attribute: "Clean-Game", description: "Clean Game!", iconColor: "#4ade80", iconName: "Icon8CircleFill"}],
    ["Perfect-Game", {attribute: "Perfect-Game", description: "Perfect Game!!!", iconColor: "#fb923c", iconName: "Icon9CircleFill"}],
]);
const FrameAttributeOrder = new Map(Array.from(FrameAttributeIcons.keys()).map((attribute, index) => [attribute, index]));

interface FrameScoreLabelInfo { altText: string; iconName?: IconName; }
const FrameScoreLabels = new Map<string, FrameScoreLabelInfo>([
    ["X", {altText: "Strike"}], ["/", {altText: "Spare"}],
    ["1S", {altText: "1 Split", iconName: "Icon1Circle"}], ["2S", {altText: "2 Split", iconName: "Icon2Circle"}],
    ["3S", {altText: "3 Split", iconName: "Icon3Circle"}], ["4S", {altText: "4 Split", iconName: "Icon4Circle"}],
    ["5S", {altText: "5 Split", iconName: "Icon5Circle"}], ["6S", {altText: "6 Split", iconName: "Icon6Circle"}],
    ["7S", {altText: "7 Split", iconName: "Icon7Circle"}], ["8S", {altText: "8 Split", iconName: "Icon8Circle"}],
    ["9S", {altText: "9 Split", iconName: "Icon9Circle"}], ["-", {altText: "Gutter", iconName: "Dash"}],
    ["F", {altText: "Fault", iconName: "ExclamationTriangle"}], ["A", {altText: "Absent", iconName: "DashCircleDotted"}]
]);

const findPlayer = (teamDetails: TrackedLeagueTeam, playerId: string | undefined) => teamDetails.roster.find(player => player.id === playerId)?.name ?? playerId ?? "UNKNOWN";
const FrameAttrHintContext = createContext<{active: FrameAttributeIconInfo[]; selected?: Frame; setActive: (info: FrameAttributeIconInfo[], frame?: Frame) => void;}>({active: [], setActive: () => undefined});

const FrameAttrToast: FC = () => {
    const {active, setActive} = use(FrameAttrHintContext);
    if (active.length === 0 || typeof document === "undefined") return null;
    return createPortal(<div className="bls-attr-toast bls-attr-toast-multi" role="status">
        <div className="bls-attr-toast-events">{active.map(info => <div className="bls-attr-toast-event" key={info.attribute}><Icon iconName={info.iconName} color={info.iconColor}/><span style={{color: info.iconColor}}>{info.description}</span></div>)}</div>
        <button type="button" className="bls-attr-toast-close" aria-label="Dismiss" onClick={() => { setActive([]); }}>×</button>
    </div>, document.body);
};

const FrameAttributeIconLegend: FC = () => {
    const {active, setActive} = use(FrameAttrHintContext);
    return <div className="bls-attr-legend">
        <div className="bls-attr-legend-icons">{Array.from(FrameAttributeIcons.values()).map(icn => {
            const isOn = active.some(item => item.attribute === icn.attribute);
            return <button key={icn.attribute} type="button" className={`bls-attr-btn bls-attr-legend-item${isOn ? " is-active" : ""}`} aria-label={icn.description} onClick={() => { setActive(isOn ? [] : [icn]); }}><Icon iconName={icn.iconName} color={icn.iconColor}/></button>;
        })}</div>
        <div className="bls-attr-callout" aria-live="polite">{active.length > 0 ? active.map(info => <span className="bls-attr-callout-item" key={info.attribute}><Icon iconName={info.iconName} color={info.iconColor}/><span style={{color: info.iconColor}}>{info.description}</span></span>) : <span className="text-body-secondary">Tap a colored frame or numbered badge for details</span>}</div>
        <ul className="bls-attr-guide">{Array.from(FrameAttributeIcons.values()).map(icn => {
            const isOn = active.some(item => item.attribute === icn.attribute);
            return <li key={icn.attribute}><button type="button" className={`bls-attr-guide-row${isOn ? " is-active" : ""}`} onClick={() => { setActive(isOn ? [] : [icn]); }}><Icon iconName={icn.iconName} color={icn.iconColor}/><span>{icn.description}</span></button></li>;
        })}</ul>
    </div>;
};

const EmptyFrames: Frame[] = Array.from({length: 10}, (_, i) => ({number: i + 1, ballScores: [[0, "A"]], cumulativeScore: 0, attributes: []}));
interface MatchupDetailsDisplayProps { matchup: LeagueMatchup; teamDetails: TrackedLeagueTeam; currentBreakpoint?: Breakpoint; }
interface TeamIndSeriesGameFramesProps { matchup: LeagueMatchup; teamDetails: TrackedLeagueTeam; gameIdx: number; }

const TeamIndSeriesGameFramesV2: FC<TeamIndSeriesGameFramesProps> = ({matchup, teamDetails, gameIdx}) => {
    const design = useDesign();
    const {selected, setActive} = use(FrameAttrHintContext);
    const playerNames = useMemo(() => matchup.scores?.playerScores.map(ps => findPlayer(teamDetails, ps.player)), [matchup, teamDetails]);
    const games = useMemo(() => matchup.scores?.playerScores.map(ps => ps.games[gameIdx]), [matchup, gameIdx]);
    const writeScoreOrLabel = (b: [number, ScoreLabel?]) => {
        const key = b[1] === "S" ? b[0].toString() + "S" : b[1];
        const label = key ? FrameScoreLabels.get(key) : undefined;
        if (key === "X" || key === "/") return <span className="bls-frame-mark" title={label?.altText}>{key}</span>;
        return label?.iconName ? <Icon iconName={label.iconName} title={label.altText}/> : <>{b[0]}</>;
    };
    const writeScoreLabelRow = (f: Frame) => <>{f.ballScores.slice(0, f.number === 10 ? 3 : 2).map((ball, i) => <div key={`${f.number}-${i}`}>{writeScoreOrLabel(ball)}</div>)}</>;
    const attributeInfo = (frame: Frame) => frame.attributes.map(attribute => FrameAttributeIcons.get(attribute)).filter((info): info is FrameAttributeIconInfo => info !== undefined).sort((a, b) => (FrameAttributeOrder.get(a.attribute) ?? Number.MAX_SAFE_INTEGER) - (FrameAttributeOrder.get(b.attribute) ?? Number.MAX_SAFE_INTEGER));
    const outlineStyle = (attributes: FrameAttributeIconInfo[]): CSSProperties => {
        if (attributes.length === 0) return {};
        const colors = attributes.map(info => info.iconColor);
        const outline = colors.length === 1 ? colors[0] : `conic-gradient(${colors.map((color, index) => `${color} ${(index / colors.length) * 100}% ${((index + 1) / colors.length) * 100}%`).join(", ")})`;
        return {"--bls-frame-outline": outline} as CSSProperties;
    };
    const keyPrefix = `fd-wk-${matchup.week}-${gameIdx}-`;
    if (design !== undefined) return <>
        {games?.map((game, i) => {
            const status = game?.blind ? "Absent" : game?.vacant ? "Vacant" : null;
            return <div key={keyPrefix + i} className="bb-matchup-frames">
                <div className="bb-frame-heading">
                    <strong>{playerNames?.[i]}</strong>
                    <span>{status ?? (game?.frames.length ? game.scratchScore : "Frame scores not recorded.")}</span>
                </div>
                {!status && game?.frames.length > 0 && <FrameStrip frames={game.frames} eventFor={frame => {
                    const attributes = attributeInfo(frame);
                    if (!attributes.length) return undefined;
                    return {
                        description: attributes.map(info => info.description).join(", "),
                        selected: selected === frame,
                        onClick: () => { setActive(attributes, frame); },
                        style: outlineStyle(attributes),
                    };
                }}/>}
            </div>;
        })}
        <FrameLegend />
    </>;
    return <>{playerNames && games && playerNames.map((pn, pi) => <div key={keyPrefix + pi} className="bls-player-frame-row mb-2">
        <div className="bls-player-name bls-frame-player-heading">{pn}</div>
        {games[pi]?.frames.length || games[pi]?.blind || games[pi]?.vacant ? <Row className="g-1 align-items-center">
            <Col xs={12}><Stack direction="horizontal" gap={1}>{(games[pi].frames.length > 0 ? games[pi].frames : EmptyFrames).map(frame => {
                const attributes = attributeInfo(frame);
                const contents = <><div className="bls-frame-balls">{writeScoreLabelRow(frame)}</div><div className="bls-frame-cum">{frame.cumulativeScore}</div></>;
                const className = `bls-frame${attributes.length > 0 ? " has-attributes" : ""}`;
                const style = outlineStyle(attributes);
                const key = `${keyPrefix}${pi}-f-${frame.number}`;
                return attributes.length > 0 ? <button type="button" className={className} style={style} aria-label={`Frame ${frame.number}: ${attributes.map(info => info.description).join(", ")}`} onClick={() => { setActive(attributes); }} key={key}>{contents}</button> : <div className={className} style={style} key={key}>{contents}</div>;
            })}</Stack></Col>
        </Row> : <p className="small text-body-secondary mb-0">Frame scores not recorded.</p>}
    </div>)}</>;
};

const TeamIndSeriesGameScoresSummary: FC<MatchupDetailsDisplayProps> = ({matchup, teamDetails, currentBreakpoint}) => {
    const keyPrefix = useId();
    const blindOrVacant = (g: TeamPlayerGameScore) => g.blind || g.vacant ? <Badge bg="dark" className="float-start">{g.blind ? "B" : "V"}</Badge> : null;
    return <Table size="sm" bordered striped responsive={true} className={`bls-score-table p-0 lh-1 my-1 text-end ${isBreakpointSmallerThan(currentBreakpoint, BS_BP_XS) ? "fs-xs" : ""}`}>
        <thead><tr><th>Player</th><th scope="col">Ent Avg</th><th scope="col">Gm 1</th><th scope="col">Gm 2</th><th scope="col">Gm 3</th><th scope="col">SS</th><th scope="col">+ Hdcp</th></tr></thead>
        <tbody>{matchup.scores?.playerScores.map(ps => <tr key={String(ps.player) + keyPrefix}><th scope="row" className="text-truncate">{findPlayer(teamDetails, ps.player)}</th><td className="text-body-tertiary text-end">{ps.enteringAverage}</td>{ps.games.map((g, i) => <td className="text-end" key={`scratch-${String(ps.player)}-${keyPrefix}-${i}`}>{blindOrVacant(g)}{g.blind || g.vacant || playedGame(g) ? g.effectiveScratchScore : "—"}</td>)}<td className="text-body-emphasis text-end">{ps.series.effectiveScratchScore}</td><td className="text-body-emphasis text-end">{ps.series.hdcpScore}</td></tr>)}
            <tr><th scope="row" colSpan={2}>Team Gm</th>{matchup.scores?.games.map((g, i) => <td className="text-body-emphasis text-end" key={`scratch-${keyPrefix}-${i}`}>{g.effectiveScratchScore}</td>)}<td className="text-end">{matchup.scores?.series.effectiveScratchScore}</td><td></td></tr>
            <tr><th scope="row" colSpan={2}>+ HDCP</th>{matchup.scores?.games.map((g, i) => <td className="text-primary-emphasis text-end" key={`hdcp-${keyPrefix}-${i}`}>{g.hdcpScore}</td>)}<td className="text-primary-emphasis text-end">{matchup.scores?.series.hdcpScore}</td><td></td></tr>
            {((matchup.opponent?.vacant || matchup.opponent?.absent) && (matchup.scores?.absentVacantHdcpGameTarget ?? 0) > 0) && <tr><th scope="row" colSpan={2}>Target</th>{matchup.scores?.games.map((_, i) => <td className="text-secondary text-end" key={`tgt-${keyPrefix}-${i}`}>{matchup.scores?.absentVacantHdcpGameTarget}</td>)}<td className="text-secondary text-end">{matchup.scores?.absentVacantHdcpSeriesTarget}</td><td></td></tr>}
        </tbody>
    </Table>;
};

const MatchupDetailsDisplay: FC<MatchupDetailsDisplayProps> = ({matchup, teamDetails, currentBreakpoint}) => {
    const hasFrameData = matchup.scores?.playerScores.some(player =>
        player.games.some(game => game.frames.length > 0)
    );
    const [activeAttr, setActiveAttr] = useState<FrameAttributeIconInfo[]>([]);
    const [selected, setSelected] = useState<Frame>();
    return <FrameAttrHintContext value={{active: activeAttr, selected, setActive: (info, frame) => {
        setActiveAttr(info);
        setSelected(frame);
    }}}>
        <Row className="gy-1 gx-1"><Col><Card className="my-1 mx-0"><CardBody className="p-1"><TeamIndSeriesGameScoresSummary matchup={matchup} teamDetails={teamDetails} currentBreakpoint={currentBreakpoint}/></CardBody></Card></Col></Row>
        {hasFrameData && <Row className="gy-1 gx-1"><Col><Card className="p-0 m-0"><CollapsibleContainer headerTitle="Frame Data" divId={`${matchup.week}-framedata`} currentBreakpoint={currentBreakpoint} hideBelowBreakpoint={BS_BP_SM} alwaysShowToggle>
            <CardBody className="px-0 py-2 m-0"><Row className="row-cols-1 gy-2 gx-2 m-0 p-0">{matchup.scores?.games.map((_game, g) => <Col key={`frames-${matchup.week}-${g}`}><Card className="my-1 mx-0 h-100"><CardBody className="p-2"><div className={`bls-game-header ${isBreakpointSmallerThan(currentBreakpoint, BS_BP_SM) ? "fs-sm" : "fs-6"}`}>Game {g + 1}</div><TeamIndSeriesGameFramesV2 matchup={matchup} teamDetails={teamDetails} gameIdx={g}/></CardBody></Card></Col>)}</Row></CardBody>
            <CardFooter className="fs-xs text-center text-body-secondary"><FrameAttributeIconLegend/></CardFooter>
        </CollapsibleContainer></Card></Col></Row>}
        {matchup.notes.length > 0 && <Row><Col><Card className="my-2 mx-0"><CardBody className="p-1"><Card.Subtitle className="p-2 mb-0">Notes</Card.Subtitle><ListGroup variant="flush">{matchup.notes.map((n, i) => <ListGroupItem className="fs-sm py-0 px-2 m-0" key={`notes-${matchup.week}-${i}`}>{n}</ListGroupItem>)}</ListGroup></CardBody></Card></Col></Row>}
        <FrameAttrToast/>
    </FrameAttrHintContext>;
};

export default MatchupDetailsDisplay;
