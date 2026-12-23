/*
 * Shared ApexCharts theming for mobile-friendly graphs © 2026
 */

import type {ApexOptions} from "apexcharts";
import type {Design, ThemeMode} from "../theme";

// ApexCharts needs literal colors for SVG gradients and opacity calculations.
// Match the surface, panel, text, muted, line and accent in appearance.scss.
function tones(surface: string, panel: string, textStrong: string, text: string, grid: string, series: string[]) {
    return {tooltipBg: surface, polygons: [surface, panel], textStrong, text, grid, series, track: grid, radar: series[0]};
}

const chartThemes = {
    "blue-lane": {
        light: tones("#ffffff", "#f3f8fc", "#102842", "#475e73", "#cbdbe9", ["#005ea5", "#006858", "#965016", "#874189", "#af2546"]),
        dark: tones("#101f30", "#0b1725", "#f6faff", "#a6bace", "#2c4158", ["#66caff", "#6ee6bc", "#ffd499", "#dcb2ff", "#ff919e"]),
    },
    "league-sheet": {
        light: tones("#fffdf7", "#f3efe5", "#201f1c", "#625c54", "#cdc4b3", ["#a4331e", "#11645e", "#735613", "#274f86", "#6e407c"]),
        dark: tones("#23211d", "#2b2923", "#fff8e9", "#cdc4b3", "#514b40", ["#ff9c80", "#76d9ce", "#f1cc71", "#90c7ff", "#e2bcf5"]),
    },
    clubhouse: {
        light: tones("#fffdf5", "#f1eedf", "#113f34", "#4b6a5e", "#c9d2bf", ["#a54117", "#11604c", "#264d92", "#7c356f", "#735513"]),
        dark: tones("#0a3c31", "#124838", "#fff2d7", "#c0d8ca", "#386758", ["#ff9e5d", "#7becbd", "#a8cfff", "#fdb3df", "#fbe285"]),
    },
    "burnt-orange": {
        light: tones("#ffffff", "#fcfaf7", "#262422", "#635c55", "#ded8d1", ["#a44600", "#315675", "#00675d", "#883552", "#634797"]),
        dark: tones("#222120", "#2c2926", "#fffaf5", "#d1c7be", "#52483f", ["#ffa45c", "#9bd4ff", "#79e2cc", "#ff99ad", "#d4baff"]),
    },
    cardinal: {
        light: tones("#ffffff", "#f6f6f7", "#202124", "#595b63", "#d9d9de", ["#9d2235", "#344967", "#006b63", "#915114", "#744085"]),
        dark: tones("#202124", "#292a2e", "#ffffff", "#c9c9cf", "#48494f", ["#e42b36", "#a9cbff", "#79e2cc", "#ffca86", "#dfbaff"]),
    },
    scoreboard: {
        light: tones("#ffffff", "#f5f7f1", "#16181b", "#545c55", "#cdd5c5", ["#456400", "#604189", "#006479", "#a52748", "#80511c"]),
        dark: tones("#201e29", "#18171e", "#fffdfc", "#c3bfd0", "#45434f", ["#ddfb44", "#c9affe", "#78e0ed", "#ff8b9d", "#ffcb83"]),
    },
};

export function chartPalette(theme: ThemeMode, design: Design = "classic") {
    const isDark = theme === "dark";
    if (design !== "classic") return {isDark, ...chartThemes[design][theme]};
    return {
        isDark,
        radar: "#ffd60a",
        polygons: isDark ? ["#0a0a0a", "#111111"] : ["#ffffff", "#f5f5f7"],
        track: isDark ? "#1a1a1a" : "#e8e8ed",
        text: isDark ? "#a1a1a6" : "#6e6e73",
        textStrong: isDark ? "#f5f5f7" : "#1d1d1f",
        grid: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)",
        tooltipBg: isDark ? "#111111" : "#ffffff",
        series: isDark
            ? ["#2997ff", "#30d158", "#ff9f0a", "#bf5af2", "#ff375f"]
            : ["#0071e3", "#34c759", "#ff9500", "#af52de", "#ff3b30"],
    };
}

/**
 * Selection-zoom icon: corner brackets + horizontal span
 * Reads as "drag a range" instead of another magnifying glass.
 */
const ICON_SELECT_RANGE =
    '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M4 9V5a1 1 0 0 1 1-1h4"/>' +
    '<path d="M4 15v4a1 1 0 0 0 1 1h4"/>' +
    '<path d="M20 9V5a1 1 0 0 0-1-1h-4"/>' +
    '<path d="M20 15v4a1 1 0 0 1-1 1h-4"/>' +
    '<path d="M8 12h8"/>' +
    '<path d="M10 10l-2 2 2 2"/>' +
    '<path d="M14 10l2 2-2 2"/>' +
    "</svg>";

/** Shared toolbar: custom range-select icon, no redundant selection tool */
export const chartToolbarTools: NonNullable<
    NonNullable<ApexOptions["chart"]>["toolbar"]
>["tools"] = {
    download: false,
    selection: false,
    zoom: ICON_SELECT_RANGE,
    zoomin: true,
    zoomout: true,
    pan: true,
    reset: true,
};

/** Base options shared by all BLS charts */
export function baseChartOptions(theme: ThemeMode, title: string, design?: Design): ApexOptions {
    const p = chartPalette(theme, design);

    return {
        chart: {
            background: "transparent",
            foreColor: p.text,
            fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
            toolbar: {
                show: true,
                offsetX: 0,
                offsetY: 0,
                autoSelected: "zoom",
                tools: chartToolbarTools,
            },
            zoom: {
                enabled: true,
                type: "x",
                autoScaleYaxis: true,
                allowMouseWheelZoom: true,
            },
            selection: {
                enabled: true,
                type: "x",
            },
            animations: {
                enabled: false,
            },
            parentHeightOffset: 0,
            redrawOnParentResize: true,
            redrawOnWindowResize: true,
        },
        theme: {
            mode: theme,
        },
        colors: p.series,
        title: {
            text: title,
            align: "left",
            margin: 8,
            style: {
                fontSize: "15px",
                fontWeight: 600,
                color: p.textStrong,
            },
        },
        grid: {
            borderColor: p.grid,
            strokeDashArray: 3,
            padding: {
                left: 8,
                right: 12,
                top: 12,
                bottom: 0,
            },
        },
        legend: {
            position: "bottom",
            horizontalAlign: "center",
            fontSize: "12px",
            fontWeight: 500,
            markers: {
                size: 6,
                offsetX: -2,
            },
            itemMargin: {
                horizontal: 10,
                vertical: 4,
            },
        },
        tooltip: {
            theme: theme,
            style: {
                fontSize: "12px",
            },
            x: {
                format: "dd MMM yyyy",
            },
        },
        dataLabels: {
            enabled: false,
        },
        noData: {
            text: "No data yet",
            style: {
                color: p.text,
                fontSize: "14px",
            },
        },
        responsive: [
            {
                breakpoint: 576,
                options: {
                    chart: {
                        height: 280,
                        toolbar: {
                            show: true,
                            tools: chartToolbarTools,
                        },
                    },
                    title: {
                        style: {
                            fontSize: "14px",
                        },
                    },
                    legend: {
                        position: "bottom",
                        fontSize: "11px",
                        itemMargin: {
                            horizontal: 6,
                            vertical: 2,
                        },
                    },
                    xaxis: {
                        labels: {
                            rotate: -45,
                            rotateAlways: true,
                            style: {
                                fontSize: "10px",
                            },
                            offsetY: 2,
                        },
                        tickAmount: 4,
                    },
                    stroke: {
                        width: 2,
                    },
                },
            },
            {
                breakpoint: 992,
                options: {
                    chart: {
                        height: 300,
                    },
                    legend: {
                        position: "bottom",
                    },
                    xaxis: {
                        labels: {
                            style: {
                                fontSize: "11px",
                            },
                        },
                        tickAmount: 6,
                    },
                },
            },
        ],
    };
}

export function datetimeAxis(theme: ThemeMode, design?: Design): ApexOptions["xaxis"] {
    const palette = chartPalette(theme, design);
    return {
            type: "datetime",
            labels: {
                datetimeUTC: false,
                format: "dd MMM",
                style: {
                    colors: palette.text,
                    fontSize: "11px",
                },
            },
            axisBorder: {
                show: false,
            },
            axisTicks: {
                show: false,
            },
            tooltip: {
                enabled: false,
            },
        };
}

/** Keep SVG and CSS series identical, with extra contrast for small labels. */
export function comparisonColors(theme: ThemeMode, design: Design) {
    if (design === "classic") return theme === "dark" ? ["#8dbfff", "#84d9ae"] : ["#205eaa", "#12654a"];
    if (design === "cardinal" && theme === "dark") return ["#ff9299", "#bccbe1"];
    return chartPalette(theme, design).series.slice(0, 2);
}
