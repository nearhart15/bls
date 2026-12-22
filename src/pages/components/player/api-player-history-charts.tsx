/* Historical API player charts © 2026 */

import {type FC, useCallback, useMemo, useRef, useState} from "react";
import type {ApexOptions} from "apexcharts";
import {Form} from "react-bootstrap";

import {motionEnabled} from "../motion";
import Chart from "../charts/safe-chart";
import {baseChartOptions, chartPalette} from "../charts/chart-theme";
import {useTheme} from "../theme";
import {useCachedFetcher} from "../cache/data-loader";
import {
    API_LEAGUE_HISTORY_CACHE_CATEGORY,
    apiHistoricalLeagueFetcher,
    type ApiHistoricalLeagueHistory,
    type ApiHistoricalPlayer,
} from "../../../data/player/api-player-history";
import {
    API_PLAYER_PROGRESS_OPTIONS,
    API_PLAYER_TIMEFRAME_OPTIONS,
    buildApiLeagueProgress,
    buildApiPlayerProgress,
    pointsForApiPlayerTimeframe,
    type ApiPlayerProgressMetric,
    type ApiPlayerTimeframe,
} from "../../../data/player/api-player-timeframe";

interface Props {
    historical: ApiHistoricalPlayer;
    importedWeeks: number;
    sheetGames?: number;
    activeSeason: string | null;
    timeframe: ApiPlayerTimeframe;
    onTimeframeChange: (timeframe: ApiPlayerTimeframe) => void;
}

function dateValue(date: string): number {
    return Date.parse(`${date}T12:00:00`);
}

const ApiPlayerHistoryCharts: FC<Props> = ({historical, importedWeeks, sheetGames, activeSeason, timeframe, onTimeframeChange}) => {
    const {theme, design} = useTheme();
    const plot = useRef<HTMLDivElement>(null);
    const pendingRange = useRef<ApiPlayerTimeframe | null>(null);
    const [overlay, setOverlay] = useState(true);
    const [showPeak, setShowPeak] = useState(false);
    const [metric, setMetric] = useState<ApiPlayerProgressMetric>("average");
    const points = useMemo(
        () => pointsForApiPlayerTimeframe(historical.history, timeframe, activeSeason),
        [historical.history, timeframe, activeSeason],
    );
    const progress = useMemo(
        () => buildApiPlayerProgress(points, metric),
        [points, metric],
    );
    const leagueFetcher = useCallback(() => apiHistoricalLeagueFetcher(), []);
    const {data: leagueData} = useCachedFetcher<ApiHistoricalLeagueHistory>(
        leagueFetcher,
        API_LEAGUE_HISTORY_CACHE_CATEGORY,
    );
    const leagueProgress = useMemo(
        () => points.length < 2 ? [] : buildApiLeagueProgress(
            leagueData?.weeks ?? [],
            metric,
            points[0]?.date,
            points[points.length - 1]?.date,
        ),
        [leagueData, metric, points],
    );

    const chartGames = points.reduce((total, p) => total + (p.weekGames ?? p.weekScores?.length ?? 0), 0);
    const firstDate = points[0]?.date;
    const lastDate = points[points.length - 1]?.date;
    const shortRange = firstDate && lastDate && dateValue(lastDate) - dateValue(firstDate) < 86400000 * 100;
    const palette = chartPalette(theme, design);
    const timeframeLabel = API_PLAYER_TIMEFRAME_OPTIONS.find(option => option.value === timeframe)?.label ?? "Career";
    const metricOption = API_PLAYER_PROGRESS_OPTIONS.find(option => option.value === metric) ?? API_PLAYER_PROGRESS_OPTIONS[0];
    const hasValues = progress.some(point => point.value != null);
    const chartBase = baseChartOptions(theme, `${metricOption.label} over time`, design);

    const leagueSeries = {
        name: "Archive Avg",
        type: "line" as const,
        data: leagueProgress.map(point => ({x: dateValue(point.date), y: point.value})),
    };
    const chartSeries: NonNullable<ApexOptions["series"]> = metric === "average"
        ? [
              {
                  name: historical.name,
                  type: "line",
                  data: progress.map(point => ({x: dateValue(point.date), y: point.value})),
              },
              {
                  name: "Weekly Avg",
                  type: "line",
                  data: progress.flatMap(point => point.weeklyValue == null
                      ? []
                      : [{x: dateValue(point.date), y: point.weeklyValue}]),
              },
              leagueSeries,
          ]
        : [
              {
                  name: historical.name,
                  type: "line",
                  data: progress.map(point => ({x: dateValue(point.date), y: point.value})),
              },
              leagueSeries,
          ];

    const hasLeague = leagueProgress.some(point => point.value != null);
    if (!overlay || !hasLeague) chartSeries.pop();
    const firstValue = progress.find(point => point.value != null);
    const lastValue = [...progress].reverse().find(point => point.value != null);
    const change = firstValue?.value != null && lastValue?.value != null && firstValue.date !== lastValue.date
        ? lastValue.value - firstValue.value : undefined;
    const peak = progress.reduce<typeof progress[number] | undefined>((best, point) =>
        point.value != null && (best?.value == null || point.value > best.value) ? point : best, undefined);
    const chartOptions: ApexOptions = {
        annotations: {points: showPeak && peak?.value != null ? [{
            x: dateValue(peak.date), y: peak.value, marker: {size: 6, fillColor: palette.series[0], strokeColor: palette.tooltipBg},
        }] : []},
        ...chartBase,
        chart: {
            ...chartBase.chart,
            id: `api-player-progress-${historical.sourcePlayerId}-${metric}`,
            // Only the completed, requested range update gets a cue. Axes and values stay final.
            events: {updated: () => {
                if (pendingRange.current !== timeframe) return;
                pendingRange.current = null;
                if (motionEnabled()) plot.current?.querySelector(".apexcharts-line-series")?.animate?.(
                    [{opacity: .55}, {opacity: 1}], {duration: 280, easing: "ease-out"});
            }},
            height: 390,
            type: "line",
        },
        series: chartSeries,
        stroke: metric === "average"
            ? {curve: ["straight", "straight", "straight"], width: [3, 2, 2.5]}
            : {curve: ["stepline", "stepline"], width: [3, 2.5]},
        markers: metric === "average"
            ? {size: [2, 4, 0], strokeWidth: 0}
            : {size: [3, 0], strokeWidth: 0},
        xaxis: {
            type: "datetime",
            tickAmount: shortRange ? Math.min(4, Math.max(1, points.length - 1)) : undefined,
            labels: {datetimeUTC: false, format: shortRange ? "MMM d" : "MMM yy", hideOverlappingLabels: true, showDuplicates: false, style: {colors: palette.text, fontSize: "11px"}},
            axisBorder: {show: false},
            axisTicks: {show: false},
        },
        grid: {
            ...chartBase.grid,
            padding: {bottom: 20},
        },
        legend: {
            ...chartBase.legend,
            offsetY: 6,
        },
        yaxis: {
            decimalsInFloat: metricOption.integer ? 0 : 1,
            labels: {
                style: {colors: palette.text, fontSize: "11px"},
                formatter: value => metricOption.integer ? Math.round(value).toLocaleString() : Number(value).toFixed(1),
            },
        },
        tooltip: {
            ...chartBase.tooltip,
            shared: true,
            intersect: false,
            x: {format: "dd MMM yyyy"},
            y: {
                formatter: (value, opts) => {
                    if (value == null) return "—";
                    const isLeagueAverage = overlay && hasLeague && opts?.seriesIndex === chartSeries.length - 1;
                    if (metricOption.integer && isLeagueAverage) return Number(value).toFixed(1);
                    return metricOption.integer ? Math.round(Number(value)).toLocaleString() : Number(value).toFixed(1);
                },
            },
        },
    };

    return (
        <div className="mb-3">
            <div className="d-flex flex-wrap align-items-end justify-content-between gap-3 mb-2">
                <div>
                    <h2 className="h5 mb-1">Progress over time</h2>
                    <span className="text-secondary small">{timeframeLabel} · {chartGames}{timeframe === "this-season" && sheetGames != null ? " of " + sheetGames + " sheet games charted" : " games charted"}
                        {firstDate && lastDate && <span className="d-block">{firstDate} – {lastDate}</span>}</span>
                </div>
                <div
                    className="d-grid gap-2"
                    style={{gridTemplateColumns: "repeat(2, minmax(0, 1fr))", width: "min(100%, 440px)"}}
                >
                    <div>
                        <Form.Label className="small mb-1" htmlFor="api-player-progress-stat">Stat</Form.Label>
                        <Form.Select
                            id="api-player-progress-stat"
                            size="sm"
                            value={metric}
                            onChange={event => { pendingRange.current = null; setShowPeak(false); setMetric(event.target.value as ApiPlayerProgressMetric); }}
                        >
                            {API_PLAYER_PROGRESS_OPTIONS.map(option => (
                                <option key={option.value} value={option.value}>{option.label}</option>
                            ))}
                        </Form.Select>
                    </div>
                    <div>
                        <Form.Label className="small mb-1" htmlFor="api-player-timeframe">Time frame</Form.Label>
                        <Form.Select
                            id="api-player-timeframe"
                            size="sm"
                            value={timeframe}
                            onChange={event => { pendingRange.current = event.target.value as ApiPlayerTimeframe; setShowPeak(false); onTimeframeChange(pendingRange.current); }}
                        >
                            {API_PLAYER_TIMEFRAME_OPTIONS.map(option => (
                                <option key={option.value} value={option.value}>{option.label}</option>
                            ))}
                        </Form.Select>
                    </div>
                </div>
            </div>
            <p className="text-secondary small mb-3">
                Archive · {importedWeeks} weeks overall. Some weeks cover only part of the league. Trailing ranges end at this bowler’s latest archive date. High games use dated scores only.
                {metric === "average" ? " Archive Avg weights each recorded game equally." : metric === "averageSeries" ? " Archive Avg weights each recorded series equally." : " Archive Avg is the mean across bowlers with available data."}
            </p>
            <div className="bls-surface-card p-2 p-md-3">
                {points.length < 2 ? <p role="status" className="text-center my-4">
                    {points.length ? "One week is available. A trend needs two weeks." : "No archived scores for this period."}
                </p> : hasValues ? (
                    <div ref={plot} className="bls-chart pb-3">
                        <div className="d-flex gap-2 flex-wrap align-items-center">
                            {hasLeague && <button className="btn btn-sm btn-outline-primary" type="button" aria-pressed={overlay}
                                onClick={() => { setOverlay(!overlay); }}>Archive Avg {overlay ? "on" : "off"}</button>}
                            {peak && <button className="btn btn-sm btn-outline-primary" type="button" aria-pressed={showPeak}
                                onClick={() => { setShowPeak(!showPeak); }}>Show peak</button>}
                            {change != null && <small>{firstValue?.date} → {lastValue?.date} · {change.toLocaleString("en-US", {signDisplay: "exceptZero", maximumFractionDigits: 1})}</small>}
                            {showPeak && peak && <span role="status">A.B.C. · {peak.date} · {metricOption.label} {peak.value?.toLocaleString()}</span>}
                        </div>
                        <Chart
                            key={`progress-${design}-${theme}-${historical.sourcePlayerId}-${metric}`}
                            options={chartOptions}
                            series={chartSeries}
                            type="line"
                            width="100%"
                            height={390}
                        />
                        {progress.length <= 5 && <div className="d-flex flex-wrap justify-content-between gap-2 small px-2">
                            {progress.map(point => <span key={point.date}>
                                {new Date(dateValue(point.date)).toLocaleDateString("en-US", {month:"short",day:"numeric"})}
                                {" · "}<strong>{point.value == null ? "—" : point.value.toLocaleString("en-US",{maximumFractionDigits:1})}</strong>
                            </span>)}
                        </div>}
                    </div>
                ) : (
                    <div className="text-secondary small text-center py-5">
                        No historical {metricOption.label.toLocaleLowerCase()} data is available for this time frame.
                    </div>
                )}
            </div>
        </div>
    );
};

export default ApiPlayerHistoryCharts;
