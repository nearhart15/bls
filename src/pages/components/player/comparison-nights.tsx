import {ComparisonBar} from "../comparison/comparison-ui";
import { normalizeResultsDate } from "../../../data/utils/source-freshness";
import { useState } from "react";
import {
  aggregatePlayerData,
  PLAYER_DETAIL_CACHE_CATEGORY,
  type PlayerListEntry,
} from "../../../data/player/player-aggregate";
import { apiStats } from "../../../data/player/api-player-data";
import { playedGame } from "../../../data/league/played-game";
import { useCachedFetcher } from "../cache/data-loader";
import { useRecentSeries } from "./use-recent-series";

interface Night {
  date: string;
  scores: number[];
  absent?: boolean;
  handicapSeries?:number|null;
}
interface Side {
  name: string;
  nights: Night[];
}
export function nightValues(row?:Night){
    if(!row?.scores.length)return [null,null,null,null,null];
    const sum=row.scores.reduce((a,b)=>a+b,0);
    return [row.scores.length===3?sum:null,sum/row.scores.length,Math.max(...row.scores),Math.min(...row.scores),row.handicapSeries??null];
}
function Nights({ a, b, latest }: { a: Side; b: Side; latest?: string }) {
  const [shared, select] = useState(false);
  const dates = [...new Set([...a.nights, ...b.nights].map((n) => n.date))]
    .sort()
    .reverse();
  const date = shared
    ? dates.find((d) =>
        [a, b].every((side) =>
          side.nights.some((n) => n.date === d && n.scores.length),
        ),
      )
    : (latest ?? dates[0]);
  const [left,right]=[a,b].map(side=>nightValues(side.nights.find(n=>n.date===date)));
  return (
    <section className="card p-3 mb-3">
      <div className="d-flex gap-2 flex-wrap">
        {[
          latest ? "Latest league week" : "Latest recorded night",
          "Latest shared night",
        ].map((label, i) => (
          <button
            type="button"
            key={label}
            aria-pressed={shared === Boolean(i)}
            className={
              "btn btn-sm " +
              (shared === Boolean(i) ? "btn-primary" : "btn-outline-primary")
            }
            onClick={() => {
              select(Boolean(i));
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {date ? (
        <div aria-live="polite">
          <strong>{date}</strong>
          {[a, b].map((side, i) => {
            const row = side.nights.find((n) => n.date === date);
            return (
              <div key={i}>
                {side.name} ·{" "}
                {row?.scores.length
                  ? row.scores.join(" + ") +
                    " = " +
                    row.scores.reduce((sum, n) => sum + n, 0)
                  : row?.absent
                    ? "Absent"
                    : "No scores recorded"}
              </div>
            );
          })}
          {latest && <div className="bls-fifa-col mt-3">
            {["Series","Game average","High game","Low game","Handicap series"].map((label,i)=>
              <ComparisonBar key={label} label={label} valueA={left[i]} valueB={right[i]} format={n=>n==null?"—":n.toLocaleString("en-US",{maximumFractionDigits:2})}/>)}
            <small>— means unavailable for this date. Series require three games.</small>
          </div>}
        </div>
      ) : (
        <p role="status">No matching night in the available records.</p>
      )}
    </section>
  );
}

export function SheetNights({
  a,
  b,
}: {
  a: PlayerListEntry;
  b: PlayerListEntry;
}) {
  const date = apiStats(a)?.sheet?.league?.date;
  const latest = normalizeResultsDate(date) ?? undefined;
  const first = useRecentSeries(a, true),
    second = useRecentSeries(b, true);
  function side(p: PlayerListEntry, rows: Night[]) {
    const slots = apiStats(p)?.latestSlots;
    return {
      name: p.name,
      nights: [
        ...rows.filter(row=>row.date!==latest),
        ...(latest
          ? [
              {
                date: latest,
                scores: apiStats(p)?.latestGames ?? [],
                handicapSeries:apiStats(p)?.latestHandicapSeries,
                absent: Boolean(
                  slots?.length && slots.every((x) => x === "Absent"),
                ),
              },
            ]
          : []),
      ],
    };
  }
  return <Nights a={side(a, first)} b={side(b, second)} latest={latest} />;
}

export function FrameNights({
  a,
  b,
  season,
  league,
}: {
  a: PlayerListEntry;
  b: PlayerListEntry;
  season: string;
  league: string;
}) {
  function useSide(p: PlayerListEntry) {
    const { data } = useCachedFetcher(
      () => aggregatePlayerData(p.id),
      PLAYER_DETAIL_CACHE_CATEGORY,
      p.id,
    );
    const nights = (data?.performanceSessions ?? [])
      .filter(
        (s) =>
          (!season || s.season === season) &&
          (!league || league === s.leagueId),
      )
      .map((s) => ({
        date: s.date,
        scores: s.games?.filter(playedGame).map((g) => g.scratchScore) ?? [],
        absent: s.games?.every((g) => g.blind),
      }));
    return { name: p.name, nights };
  }
  const first = useSide(a),
    second = useSide(b);
  return <Nights a={first} b={second} />;
}
