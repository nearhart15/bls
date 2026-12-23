import {TeamLogo} from "../team-logo";
import { normalizeResultsDate } from "../../../data/utils/source-freshness";
import { canonicalPlayerId } from "../../../data/player/api-identity";
import PlayerScorecard from "./player-scorecard";
import { useRecentSeries } from "./use-recent-series";
import { buildRivalryPath } from "../comparison/rivalry-data";
import { Suspense, lazy, type FC, useCallback, useMemo, useState } from "react";
import { Link } from "react-router";
import { Alert, Card, CardBody, Col, Row } from "react-bootstrap";
import type { PlayerListEntry } from "../../../data/player/player-aggregate";
import { apiStats } from "../../../data/player/api-player-data";
import {
  API_PLAYER_HISTORY_CACHE_CATEGORY,
  API_PLAYER_HISTORY_INDEX_CACHE_CATEGORY,
  apiHistoricalPlayerFetcher,
  apiPlayerHistoryIndexFetcher,
  findHistoricalPlayer,
  type ApiHistoricalPlayerResult,
  type ApiPlayerHistoryIndexFile,
} from "../../../data/player/api-player-history";
import {
  API_PLAYER_TIMEFRAME_OPTIONS,
  pointsForApiPlayerTimeframe,
  sheetSeasonKey,
  summarizeApiPlayerHistory,
  type ApiPlayerTimeframe,
  type ApiPlayerTimeframeSummary,
} from "../../../data/player/api-player-timeframe";
import ErrorDisplay from "../error-display";
import { useCachedFetcher } from "../cache/data-loader";
import Loader from "../loader";
import { usePlayerIndexData } from "./use-player-index-data";
import { numberFormat } from "./api-player-metrics";

const ApiPlayerHistoryCharts = lazy(() => import("./api-player-history-charts"));

function profileDate(value?: string | null) {
  const date = normalizeResultsDate(value);
  return date
    ? new Date(date + "T12:00:00").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : undefined;
}
interface DetailMetric {
  label: string;
  get: (p: PlayerListEntry) => number | null;
  integer?: boolean;
  zeroIsMissing?: boolean;
}
const detailMetrics: DetailMetric[] = [
  { label: "Average", get: (p) => p.average },
  { label: "Handicap", get: (p) => apiStats(p)?.handicap ?? null, integer: true },
  { label: "Games", get: (p) => p.games, integer: true },
  { label: "Series Bowled", get: (p) => apiStats(p)?.seriesCount ?? null, integer: true },
  { label: "Pinfall", get: (p) => p.pinfall, integer: true },
  { label: "Avg Series", get: (p) => apiStats(p)?.averageSeries ?? null },
  { label: "High Game", get: (p) => p.highGame, integer: true, zeroIsMissing: true },
  { label: "High Series", get: (p) => p.highSeries, integer: true, zeroIsMissing: true },
  {
    label: "High Hdcp Game",
    get: (p) => apiStats(p)?.highHandicapGame ?? null,
    integer: true,
    zeroIsMissing: true,
  },
  {
    label: "High Hdcp Series",
    get: (p) => apiStats(p)?.highHandicapSeries ?? null,
    integer: true,
    zeroIsMissing: true,
  },
  { label: "Known 200+ Games", get: (p) => apiStats(p)?.known200Games ?? null, integer: true },
  { label: "Known 600+ Series", get: (p) => apiStats(p)?.known600Series ?? null, integer: true },
  { label: "Known 700+ Series", get: (p) => apiStats(p)?.known700Series ?? null, integer: true },
];
function populationSummary(players: PlayerListEntry[], metric: DetailMetric) {
  const values = players
    .map(metric.get)
    .filter((v): v is number => v != null && Number.isFinite(v) && (!metric.zeroIsMissing || v > 0));
  if (values.length === 0) return null;
  const avg = values.reduce((sum, v) => sum + v, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + (v - avg) ** 2, 0) / values.length;
  return { avg, sd: Math.sqrt(variance), n: values.length };
}
function formatMetric(value: number, integer = false) {
  return integer ? Math.round(value).toLocaleString() : numberFormat.format(value);
}
function historicalMetricValue(summary: ApiPlayerTimeframeSummary, metric: DetailMetric): number | null {
  switch (metric.label) {
    case "Average":
      return summary.average;
    case "Handicap":
      return summary.handicap;
    case "Games":
      return summary.games;
    case "Series Bowled":
      return summary.seriesCount;
    case "Pinfall":
      return summary.pinfall;
    case "Avg Series":
      return summary.averageSeries;
    case "High Game":
      return summary.highGame;
    case "High Series":
      return summary.highSeries;
    case "High Hdcp Game":
      return summary.highHandicapGame;
    case "High Hdcp Series":
      return summary.highHandicapSeries;
    case "Known 200+ Games":
      return summary.known200Games;
    case "Known 600+ Series":
      return summary.known600Series;
    case "Known 700+ Series":
      return summary.known700Series;
    default:
      return null;
  }
}
function scopedMetricValue(
  player: PlayerListEntry,
  metric: DetailMetric,
  timeframe: ApiPlayerTimeframe,
  summary: ApiPlayerTimeframeSummary | null,
): number | null {
  if (timeframe === "this-season" || summary == null) return metric.get(player);
  return historicalMetricValue(summary, metric);
}

export const ApiPlayerDetail: FC<{ playerId: string }> = ({ playerId }) => {
  const { data, isLoading, error } = usePlayerIndexData("api");
  const p = data?.find((c) => c.id === canonicalPlayerId(playerId));
  const recent = useRecentSeries(p);
  const currentTeamName = p?.appearanceSlices[0]?.teamName;
  const [timeframe, setTimeframe] = useState<ApiPlayerTimeframe>("this-season");

  const indexFetcher = useCallback(() => apiPlayerHistoryIndexFetcher(), []);
  const {
    data: indexData,
    isLoading: indexLoading,
    error: indexError,
  } = useCachedFetcher<ApiPlayerHistoryIndexFile>(indexFetcher, API_PLAYER_HISTORY_INDEX_CACHE_CATEGORY);
  const historicalEntry = useMemo(
    () => (indexData && p ? findHistoricalPlayer(indexData, p.name, currentTeamName) : null),
    [indexData, p, currentTeamName],
  );
  const sourcePlayerId = historicalEntry?.sourcePlayerId ?? 0;
  const historyFile = historicalEntry?.historyFile ?? (sourcePlayerId > 0 ? `${sourcePlayerId}.json` : "");
  const playerHistoryFetcher = useCallback(
    async (): Promise<ApiHistoricalPlayerResult> => ({
      player: historyFile ? await apiHistoricalPlayerFetcher(historyFile) : null,
    }),
    [historyFile],
  );
  const {
    data: historyData,
    isLoading: historyLoading,
    error: historyError,
  } = useCachedFetcher<ApiHistoricalPlayerResult>(
    playerHistoryFetcher,
    API_PLAYER_HISTORY_CACHE_CATEGORY,
    historyFile,
  );
  const historical = historyData?.player ?? null;
  const activeSeason = sheetSeasonKey(p && apiStats(p)?.sheet?.league);
  const historicalPoints = useMemo(
    () => (historical ? pointsForApiPlayerTimeframe(historical.history, timeframe, activeSeason) : []),
    [historical, timeframe, activeSeason],
  );
  const historicalSummary = useMemo(
    () => (historical ? summarizeApiPlayerHistory(historicalPoints) : null),
    [historical, historicalPoints],
  );

  if (isLoading) return <Loader />;
  if (error != null) return <ErrorDisplay message="Error loading API player stats." error={error} />;
  if (!p) return <ErrorDisplay message={`Player not found in API data: ${playerId}`} />;

  const a = p.appearanceSlices[0],
    d = apiStats(p),
    players = data ?? [];
  const slots = d?.latestSlots ?? d?.latestGames ?? [];
  const sheetDate = profileDate(d?.sheet?.league?.date);
  const prior = d && !d.latestGames.length ? recent[0] : undefined;
  const absent = slots.length > 0 && slots.every((score) => score === "Absent");
  const lastPlayedDate = prior
    ? new Date(prior.date + "T12:00:00").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "";
  const priorTotal = prior?.scores.reduce((sum, score) => sum + score, 0);
  const timeframeLabel =
    API_PLAYER_TIMEFRAME_OPTIONS.find((option) => option.value === timeframe)?.label ?? "Career";
  const recorded = historical
    ? pointsForApiPlayerTimeframe(historical.history, "this-season", activeSeason).filter(
        (point) => point.weekScores?.length,
      )
    : [];
  const gameCount = recorded.reduce((n, point) => n + (point.weekScores?.length ?? 0), 0);
  const through = recorded[recorded.length - 1]?.date;
  const archiveStatus =
    indexLoading || historyLoading
      ? "Loading historical archive…"
      : indexError || historyError || !historical
        ? "Chart history unavailable. Current sheet scores appear above."
        : timeframe === "this-season"
          ? `Season totals from the sheet through ${sheetDate ?? "an unknown date"}. ${historicalPoints.length ? "Chart through " + profileDate(historicalPoints[historicalPoints.length - 1].date) + "." : "No matching archive weeks for this season."}`
          : `${timeframeLabel} archive · ${historicalPoints.filter((point) => (point.weekGames ?? 0) > 0).length} recorded scoring weeks`;

  return (
    <div className="container-md">
      {Boolean(indexError || historyError) && (
        <Alert variant="danger" className="py-2">
          <strong>Historical data error:</strong> Some archived player history could not be loaded.
          Current-season stats are still available.
        </Alert>
      )}
      {historicalEntry && historical && (
        <Link
          className="btn btn-primary mb-2"
          to={
            "/studio/archive/" +
            encodeURIComponent(historicalEntry.playerKey || historicalEntry.normalizedName) +
            (timeframe === "career" || (timeframe === "this-season" && !gameCount)
              ? "?period=Career"
              : timeframe === "this-season"
                ? ""
                : "?period=Custom&from=" +
                  (historicalPoints[0]?.date ?? "") +
                  "&to=" +
                  (historicalPoints[historicalPoints.length - 1]?.date ?? ""))
          }
        >
          {timeframe !== "this-season"
            ? "Explore archive · " + timeframeLabel
            : gameCount
              ? "Explore " +
                gameCount +
                " archived games · through " +
                new Date(String(through) + "T12:00:00").toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                })
              : "No chart history this season · Explore career archive"}{" "}
          ↗
        </Link>
      )}
      {historical && (
        <p>
          Season archive · {gameCount} of {p.games} games available.{" "}
          {through && <>Through {profileDate(through)}.</>}
        </p>
      )}
      <PlayerScorecard
        name={p.name}
        source={"A.B.C. Data · " + (sheetDate ?? "current sheet")}
        context={<><TeamLogo name={a?.teamName} compact/>{a?.teamName ?? "Substitute"} · {a?.leagueName ?? "Beer League"}</>}
        rivalryPath={buildRivalryPath("api", p.id)}
        recordsLabel="Season records · current sheet"
        records={[
          { label: "Official sheet average", value: p.average != null ? numberFormat.format(p.average) : "—" },
          { label: "Calculated average", value: p.games > 0 ? (p.pinfall / p.games).toFixed(2) : "—" },
          { label: "Games bowled", value: p.games.toLocaleString() },
          { label: "High game", value: p.highGame > 0 ? p.highGame.toLocaleString() : "—" },
          { label: "High series", value: p.highSeries > 0 ? p.highSeries.toLocaleString() : "—" },
        ]}
        latest={
          prior && priorTotal != null
            ? {
                label: "Last series bowled",
                context:
                  lastPlayedDate +
                  " · Week " +
                  prior.week +
                  (absent ? " · Absent " + (sheetDate ?? "on current sheet") : ""),
                games: prior.scores.map((score, i) => ({ label: "Game " + (i + 1), score })),
                total: priorTotal,
                average: priorTotal / prior.scores.length,
              }
            : d && slots.length > 0
              ? {
                  label: "Latest on the sheet",
                  context: sheetDate ?? "Current published league sheet",
                  games: slots.map((score, i) => ({
                    label: "Game " + (i + 1),
                    score: typeof score === "number" ? score : null,
                    status: typeof score === "string" ? score : undefined,
                  })),
                  total: d.latestTotal,
                  average: d.latestAverage,
                  handicapTotal: d.latestHandicapSeries,
                }
              : null
        }
      />
      <p className="small text-body-secondary mb-3">{archiveStatus}</p>
      {historical && (
        <Suspense fallback={<Loader />}>
          <ApiPlayerHistoryCharts
            historical={historical}
            sheetGames={p.games}
            activeSeason={activeSeason}
            importedWeeks={indexData?.importedWeeks ?? 0}
            timeframe={timeframe}
            onTimeframeChange={setTimeframe}
          />
        </Suspense>
      )}
      <h3 className="h5 mt-4">
        {timeframe === "this-season" || !historical
          ? "A.B.C. season totals · " + (sheetDate ?? "current sheet")
          : timeframeLabel + " · recorded weeks"}
      </h3>
      {(timeframe === "this-season" || !historical) && (
        <p className="small text-body-secondary mb-1">
          Verified scores cover {d?.verifiedGames ?? 0} of {p.games} games. Series stats use complete nights. ≥
          means at least.
        </p>
      )}
      {(timeframe === "this-season" || !historical) && (
        <details className="small text-body-secondary mb-3">
          <summary>How averages and benchmarks work</summary>
          Official averages drop fractional pins. Comparisons use the mean per active bowler, including
          substitutes. SD measures the spread. Series and milestone benchmarks include only fully covered
          bowlers.
        </details>
      )}
      <details className="clean-detail" open={timeframe!=="this-season" && !!historical}>
      <summary>Detailed statistics and league benchmarks</summary>
      <Row className="g-3 mb-3">
        {detailMetrics.map((metric) => {
          const raw = scopedMetricValue(p, metric, timeframe, historicalSummary);
          const summary =
            timeframe === "this-season"
              ? populationSummary(
                  players.filter(
                    (row) =>
                      row.games > 0 &&
                      (!(
                        metric.label.startsWith("Known") ||
                        metric.label === "Series Bowled" ||
                        metric.label === "Avg Series"
                      ) ||
                        apiStats(row)?.verifiedGames === row.games),
                  ),
                  metric,
                )
              : null;
          const display =
            raw == null || (metric.zeroIsMissing && raw === 0) ? "—" : formatMetric(raw, metric.integer);
          return (
            <Col xs={6} md={4} key={metric.label}>
              <Card className="h-100 bls-profile-card">
                <CardBody>
                  <div className="small text-body-secondary">
                    {metric.label === "Series Bowled"
                      ? "Recorded series"
                      : metric.label === "Avg Series"
                        ? "Recorded series avg"
                        : metric.label}
                  </div>
                  <div className="fs-4 fw-semibold">
                    {(timeframe === "this-season" || !historical) &&
                    (d?.verifiedGames ?? 0) < p.games &&
                    raw != null &&
                    raw > 0 &&
                    metric.label.startsWith("Known")
                      ? "≥ "
                      : ""}
                    {display}
                  </div>
                  {summary && (
                    <div
                      className="small text-body-secondary mt-1"
                      title={`Across ${summary.n} API bowlers with available data`}
                    >
                      Bowler mean {formatMetric(summary.avg)} · n={summary.n} · SD {formatMetric(summary.sd)}
                    </div>
                  )}
                </CardBody>
              </Card>
            </Col>
          );
        })}
      </Row></details>
    </div>
  );
};
