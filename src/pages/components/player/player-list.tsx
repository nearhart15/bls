import {playerTeams} from "../../../data/player/player-teams";
import {apiPlayerListFetcher} from "../../../data/player/api-player-data";
import {useDirectory,useDirectoryField} from "./directory-state";
import {aggregateSlices as mergeSlices} from "../../../data/player/slice-stats";
import {SortHeader} from "../sort-header";
/*
 * Player index — sortable performance table with season scope filters © 2026
 */

import {type FC, useCallback, useId, useMemo} from "react";
import {Link} from "react-router";
import {Badge, Card, CardBody, CardHeader, Form, Table} from "react-bootstrap";

import {
    buildFullPlayerList,
    PLAYER_INDEX_CACHE_CATEGORY,
    type PlayerListEntry,
} from "../../../data/player/player-aggregate";
import {useCachedFetcher} from "../cache/data-loader";
import Loader from "../loader";
import ErrorDisplay from "../error-display";
import {useTheme} from "../theme";
import {useMyPlayer} from "../my-player";
import {comparePinnedThen} from "../../../data/player/player-pin";
import {availableSeasons, slicesForSeason} from "../../../data/player/season-scope";
import {MicroBarChart, RatingBadge, Sparkline} from "../charts/mini-charts";
import {performanceRatingFromAverage, performanceRatingFromDelta} from "../charts/performance-rating";

const numberFormat = Intl.NumberFormat("en-US", {style: "decimal", maximumFractionDigits: 1});

type SortKey = "rank" | "name" | "average" | "games" | "pinfall" | "highGame" | "highSeries" | "games200" | "grade";
type SortDir = "asc" | "desc";
export type PlayerScope = "career" | "current" | "current-year" | "last-season" | "last-year";

interface DisplayRow {
    id: string;
    name: string;
    average: number | null;
    games: number;
    pinfall: number;
    highGame: number;
    highSeries: number;
    games200: number;
    ratingDelta: number | null;
    ratingGameCount: number;
    weekAverages?: number[];
    weekSeries?: number[];
}

function performanceDelta(row: DisplayRow): number | null {
    if (row.ratingGameCount <= 0 || row.ratingDelta == null || Number.isNaN(row.ratingDelta)) return null;
    return row.ratingDelta;
}

function rowRating(row: DisplayRow): number {
    const delta = performanceDelta(row);
    const rating = delta != null ? performanceRatingFromDelta(delta) : performanceRatingFromAverage(row.average);
    return rating ?? -1;
}

function compareRows(a: DisplayRow, b: DisplayRow, key: SortKey, dir: SortDir, pinDefaultOrder: boolean): number {
    const mul = dir === "asc" ? 1 : -1;
    let cmp: number;
    switch (key) {
        case "name": cmp = a.name.localeCompare(b.name); break;
        case "average": cmp = (a.average ?? -1) - (b.average ?? -1); break;
        case "games": cmp = a.games - b.games; break;
        case "pinfall": cmp = a.pinfall - b.pinfall; break;
        case "highGame": cmp = a.highGame - b.highGame; break;
        case "highSeries": cmp = a.highSeries - b.highSeries; break;
        case "games200": cmp = a.games200 - b.games200; break;
        case "grade": cmp = rowRating(a) - rowRating(b); break;
        case "rank":
        default:
            cmp = a.games - b.games || (a.average ?? 0) - (b.average ?? 0);
            break;
    }
    if (cmp === 0) cmp = a.name.localeCompare(b.name);
    return pinDefaultOrder ? comparePinnedThen(a.name, b.name, cmp * mul) : (cmp * mul || a.name.localeCompare(b.name));
}

function resolveCurrentSeason(entries: PlayerListEntry[]): string {
    return availableSeasons(entries)[0] ?? "";
}

function sliceMatchesLastYear(season: string, year: number): boolean {
    return season === String(year);
}

function toDisplayRows(entries: PlayerListEntry[], scope: PlayerScope): DisplayRow[] {
    const currentSeason = resolveCurrentSeason(entries);
    const lastSeason = availableSeasons(entries)[1];
    const currentYear = new Date().getFullYear();
    const lastYear = currentYear - 1;
    const rows: DisplayRow[] = [];
    for (const e of entries) {
        let stats: Omit<DisplayRow, "id" | "name" | "weekAverages" | "weekSeries">;
        if (scope === "career") {
            stats = {
                average: e.average,
                games: e.games,
                pinfall: e.pinfall,
                highGame: e.highGame,
                highSeries: e.highSeries,
                games200: e.games200,
                ratingDelta: e.ratingDelta ?? null,
                ratingGameCount: e.ratingGameCount ?? 0,
            };
        } else if (scope === "current") {
            stats = mergeSlices(e.seasonSlices.filter((s) => s.season === currentSeason));
        } else if (scope === "last-season") {
            stats = mergeSlices(slicesForSeason(e.seasonSlices, lastSeason));
        } else if (scope === "current-year") {
            stats = mergeSlices(e.calendarSlices.filter((s) => sliceMatchesLastYear(s.season, currentYear)));
        } else {
            stats = mergeSlices(e.calendarSlices.filter((s) => sliceMatchesLastYear(s.season, lastYear)));
        }
        if (stats.games <= 0) continue;
        rows.push({
            id: e.id, name: e.name, ...stats,
            weekAverages: scope === "career" ? e.weekAverages : undefined,
            weekSeries: scope === "career" ? e.weekSeries : undefined,
        });
    }
    return rows;
}

function firstNameMatches(name: string, candidates: string[]): boolean {
    const firstName = name.trim().split(/\s+/)[0]?.toLocaleLowerCase() ?? "";
    return candidates.some((candidate) => candidate.trim().toLocaleLowerCase() === firstName);
}


const SCOPE_OPTIONS: {id: PlayerScope; label: string; hint: string}[] = [
    {id: "current", label: "Current season", hint: "Most recent league season"},
    {id: "current-year", label: "This calendar year", hint: "Games bowled since January 1"},
    {id: "last-season", label: "Last season", hint: "The season before the current season"},
    {id: "last-year", label: "Last calendar year", hint: "Games bowled in the prior calendar year"},
    {id: "career", label: "Career", hint: "All seasons combined"},
];

interface PlayerListProps {
    defaultScope?: PlayerScope;
    lockScope?: boolean;
    title?: string;
    showTrend?: boolean;
    showRating?: boolean;
    includeFirstNames?: string[];
    excludeFirstNames?: string[];
}

const PlayerList: FC<PlayerListProps> = ({
    defaultScope = "current",
    lockScope = false,
    title = "Bowler Performance",
    showTrend = true,
    showRating = true,
    includeFirstNames,
    excludeFirstNames,
}) => {
    const {theme} = useTheme();
    const isDark = theme === "dark";
    const fetcher = useCallback(() => buildFullPlayerList(), []);
    const {data, isLoading, error} = useCachedFetcher<PlayerListEntry[]>(fetcher, PLAYER_INDEX_CACHE_CATEGORY);
    const [scope, setScope] = useDirectoryField<PlayerScope>("scope",defaultScope);
    const [sortKey, setSortKey] = useDirectoryField<SortKey>("frameSort","games");
    const [sortDir, setSortDir] = useDirectoryField<SortDir>("frameDir","desc");
    const preferredId = useMyPlayer("frame")?.playerId;
    const [explicitSort, setExplicitSort] = useDirectoryField("explicit",false);
    const [query,setQuery]=useDirectory(Boolean(data)&&!isLoading);
    const sortControlId = useId();

    const onSort = (key: SortKey) => {
        setExplicitSort(true);
        if (key === sortKey) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
        else {
            setSortKey(key);
            setSortDir(key === "name" ? "asc" : "desc");
        }
    };

    const currentSeasonLabel = useMemo(() => (data ? resolveCurrentSeason(data) : ""), [data]);
    const lastSeasonLabel = useMemo(() => (data ? availableSeasons(data)[1] : undefined), [data]);
    const lastYearLabel = String(new Date().getFullYear() - 1);
    const {data:sheet}=useCachedFetcher(apiPlayerListFetcher,PLAYER_INDEX_CACHE_CATEGORY+"-api",undefined,Boolean(query.trim())&&!lockScope);
    const aliases=useMemo(()=>{
        const names=new Map<string,string>();
        if(query.trim()&&sheet&&data)for(const team of playerTeams(data,sheet)){
            for(const {name,pair} of team.players)if(pair.api&&pair.frame)names.set(pair.frame.playerId,name);
        }
        return names;
    },[data,sheet,query]);
    const sorted = useMemo(() => {
        if (!data) return [];
        const pinDefaultOrder = !explicitSort;
        return toDisplayRows(data, scope)
            .filter((row) => {
                if(!lockScope&&!(row.name+" "+(aliases.get(row.id)??"")).toLowerCase().includes(query.trim().toLowerCase())) return false;
                if (includeFirstNames?.length && !firstNameMatches(row.name, includeFirstNames)) return false;
                if (excludeFirstNames?.length && firstNameMatches(row.name, excludeFirstNames)) return false;
                return true;
            })
            .sort((a, b) => {
                if (pinDefaultOrder && preferredId) {
                    const priority = Number(b.id === preferredId) - Number(a.id === preferredId);
                    if (priority) return priority;
                }
                return compareRows(a, b, sortKey, sortDir, pinDefaultOrder);
            });
    }, [data, aliases, query, lockScope, preferredId, scope, sortKey, sortDir, explicitSort, includeFirstNames, excludeFirstNames]);

    return (
        <Card className="mb-0 h-100 bls-perf-card">
            <CardHeader className="directory-search d-flex align-items-center justify-content-between flex-wrap gap-2">
                <span>{title}</span>
                {!lockScope && <><input type="search" className="form-control w-auto" placeholder="Find a bowler" aria-label="Find a bowler" value={query} onChange={e=>{setQuery(e.target.value);}}/>
                {(query||scope!==defaultScope)&&<button className="btn btn-sm btn-outline-secondary" onClick={()=>{setScope(defaultScope);setQuery("");}}>Clear filters</button>}</>}
                {data && <Badge bg="secondary" pill>{sorted.length} {sorted.length===1?"bowler":"bowlers"}</Badge>}
            </CardHeader>
            {!lockScope && (
                <div className="bls-scope-bar px-3 pt-3">
                    <div className="bls-scope-pills" role="tablist" aria-label="Stats scope">
                        {SCOPE_OPTIONS.map((opt) => {
                            const active = scope === opt.id;
                            let sub = opt.hint;
                            if (opt.id === "current" && currentSeasonLabel) sub = currentSeasonLabel;
                            if (opt.id === "last-season") sub = lastSeasonLabel ?? "No previous season";
                            if (opt.id === "current-year") sub = String(new Date().getFullYear());
                            if (opt.id === "last-year") sub = lastYearLabel;
                            return (
                                <button key={opt.id} type="button" role="tab" aria-selected={active} className={`bls-scope-pill${active ? " is-active" : ""}`} title={opt.hint} onClick={() => { setScope(opt.id); }}>
                                    <span className="bls-scope-pill-label">{opt.label}</span>
                                    <span className="bls-scope-pill-sub">{sub}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}
            {isLoading && <CardBody><Loader /></CardBody>}
            {error != null && <ErrorDisplay message="Error loading players." error={error} />}
            {data && (
                <>
                <div className="bls-player-mobile-sort">
                    <div>
                        <Form.Label htmlFor={`${sortControlId}-metric`}>Sort by</Form.Label>
                        <Form.Select id={`${sortControlId}-metric`} value={explicitSort ? sortKey : "default"} onChange={(event) => {
                            if (event.target.value === "default") {
                                setSortKey("games");
                                setSortDir("desc");
                                setExplicitSort(false);
                            } else {
                                const key = event.target.value as SortKey;
                                setSortKey(key);
                                setSortDir(key === "name" ? "asc" : "desc");
                                setExplicitSort(true);
                            }
                        }}>
                            <option value="default">Team order</option>
                            <option value="name">Bowler name</option>
                            <option value="average">Average</option>
                            <option value="games">Games</option>
                            <option value="pinfall">Total pins</option>
                            <option value="highGame">High game</option>
                            <option value="highSeries">High series</option>
                            <option value="games200">200+ games</option>
                            {showRating && <option value="grade">Rating</option>}
                            {sortKey === "rank" && <option value="rank">Rank</option>}
                        </Form.Select>
                    </div>
                    <div>
                        <Form.Label htmlFor={`${sortControlId}-direction`}>Order</Form.Label>
                        <Form.Select id={`${sortControlId}-direction`} disabled={!explicitSort} value={sortDir} onChange={(event) => { setSortDir(event.target.value as SortDir); }}>
                            <option value="desc">{sortKey === "name" ? "Z to A" : "Highest first"}</option>
                            <option value="asc">{sortKey === "name" ? "A to Z" : "Lowest first"}</option>
                        </Form.Select>
                    </div>
                </div>
                <div className="bls-perf-scroll bls-perf-table-wrap">
                    <Table className="bls-perf-table mb-0" size="sm" responsive>
                        <thead>
                            <tr>
                                <SortHeader label="#" sortKey="rank" active={sortKey} dir={sortDir} onSort={onSort} className="text-center" style={{width: "2.5rem"}} />
                                <SortHeader label="Bowler" sortKey="name" active={sortKey} dir={sortDir} onSort={onSort} />
                                <SortHeader label="Avg" sortKey="average" active={sortKey} dir={sortDir} onSort={onSort} className="text-end" />
                                <SortHeader label="Games" sortKey="games" active={sortKey} dir={sortDir} onSort={onSort} className="text-end d-none d-sm-table-cell" />
                                <SortHeader label="Pins" sortKey="pinfall" active={sortKey} dir={sortDir} onSort={onSort} className="text-end d-none d-md-table-cell" />
                                <SortHeader label="HG" sortKey="highGame" active={sortKey} dir={sortDir} onSort={onSort} className="text-end d-none d-md-table-cell" />
                                <SortHeader label="HS" sortKey="highSeries" active={sortKey} dir={sortDir} onSort={onSort} className="text-end d-none d-lg-table-cell" />
                                <SortHeader label="200+" sortKey="games200" active={sortKey} dir={sortDir} onSort={onSort} className="text-end d-none d-sm-table-cell" />
                                {showTrend && <th className="d-none d-xl-table-cell text-center">Trend</th>}
                                {showRating && <SortHeader label="Rating" sortKey="grade" active={sortKey} dir={sortDir} onSort={onSort} className="text-center" />}
                            </tr>
                        </thead>
                        <tbody>
                            {sorted.length === 0 && (
                                <tr><td colSpan={10} className="text-center text-body-secondary py-4">{query?"No matching bowler here. Try A.B.C. Data for the full league roster.":"No bowlers with games in this scope."}</td></tr>
                            )}
                            {sorted.map((p, idx) => {
                                const delta = performanceDelta(p);
                                const rating = delta != null ? performanceRatingFromDelta(delta) : performanceRatingFromAverage(p.average);
                                return (
                                    <tr key={p.id}>
                                        <td className="text-center text-body-secondary fw-semibold">{idx + 1}</td>
                                        <td><Link to={`/player/${p.id}`} className="bls-link fw-semibold">{p.name}</Link></td>
                                        <td className="text-end fw-semibold tabular-nums">{p.average != null ? numberFormat.format(p.average) : "—"}</td>
                                        <td className="text-end d-none d-sm-table-cell tabular-nums">{p.games || "—"}</td>
                                        <td className="text-end d-none d-md-table-cell tabular-nums">{p.pinfall || "—"}</td>
                                        <td className="text-end d-none d-md-table-cell tabular-nums">{p.highGame || "—"}</td>
                                        <td className="text-end d-none d-lg-table-cell tabular-nums">{p.highSeries || "—"}</td>
                                        <td className="text-end d-none d-sm-table-cell tabular-nums">{p.games200 || "—"}</td>
                                        {showTrend && (
                                            <td className="d-none d-xl-table-cell text-center">
                                                {p.weekAverages && p.weekAverages.length > 1 ? (
                                                    <div className="d-flex justify-content-center gap-2 align-items-center">
                                                        <MicroBarChart values={p.weekSeries ?? p.weekAverages} isDark={isDark} />
                                                        <Sparkline values={p.weekAverages} isDark={isDark} />
                                                    </div>
                                                ) : <span className="bls-mini-empty">—</span>}
                                            </td>
                                        )}
                                        {showRating && (
                                        <td className="text-center">
                                            <RatingBadge
                                                rating={rating}
                                                delta={delta}
                                                bookAverage={delta == null ? p.average : null}
                                                comparedAverage={delta != null ? p.average : null}
                                                sampleLabel="game scores vs entering average"
                                            />
                                        </td>
                                        )}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </Table>
                </div>
                <div className="bls-player-cards">
                    {sorted.length === 0 && (
                        <div className="text-center text-body-secondary py-4">{query?"No matching bowler here. Try A.B.C. Data for the full league roster.":"No bowlers with games in this scope."}</div>
                    )}
                    {sorted.map((p, idx) => {
                        const delta = performanceDelta(p);
                        const rating = delta != null ? performanceRatingFromDelta(delta) : performanceRatingFromAverage(p.average);
                        return (
                            <div className="bls-player-card" key={`card-${p.id}`}>
                                <div className="bls-player-card-top">
                                    <div>
                                        <div className="bls-player-card-meta">#{idx + 1}</div>
                                        <Link to={`/player/${p.id}`} className="bls-link bls-player-card-name">{p.name}</Link>
                                    </div>
                                    {showRating && <RatingBadge
                                        rating={rating}
                                        delta={delta}
                                        bookAverage={delta == null ? p.average : null}
                                        comparedAverage={delta != null ? p.average : null}
                                        sampleLabel="game scores vs entering average"
                                    />}
                                </div>
                                <details><summary>Avg {p.average!=null?numberFormat.format(p.average):"—"} · {p.games} games · Details</summary><div className="bls-player-card-grid">
                                    <div className="bls-player-card-stat"><strong>{p.average != null ? numberFormat.format(p.average) : "—"}</strong><span>Avg</span></div>
                                    <div className="bls-player-card-stat"><strong>{p.games || "—"}</strong><span>Games</span></div>
                                    <div className="bls-player-card-stat"><strong>{p.pinfall || "—"}</strong><span>Pins</span></div>
                                    <div className="bls-player-card-stat"><strong>{p.highGame || "—"}</strong><span>High gm</span></div>
                                    <div className="bls-player-card-stat"><strong>{p.highSeries || "—"}</strong><span>High ser</span></div>
                                    <div className="bls-player-card-stat"><strong>{p.games200 || "—"}</strong><span>200+</span></div>
                                </div></details>
                            </div>
                        );
                    })}
                </div>
                </>
            )}
        </Card>
    );
};

export default PlayerList;
