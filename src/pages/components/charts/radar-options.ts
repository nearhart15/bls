import type {ApexOptions} from "apexcharts";
import type {Design, ThemeMode} from "../theme";
import {chartPalette} from "./chart-theme";

export function radarOptions(theme: ThemeMode, narrow: boolean, categories: string[], displayVals: string[], opacity = 0.2, design?: Design): ApexOptions {
    const palette = chartPalette(theme, design);
    return {
        chart: {type: "radar", background: "transparent", toolbar: {show: false}, fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', parentHeightOffset: 0},
        theme: {mode: theme},
        colors: [palette.radar],
        fill: {opacity},
        stroke: {width: 3, colors: [palette.radar]},
        markers: {size: narrow ? 4 : 5, colors: [palette.radar], strokeColors: palette.polygons[0], strokeWidth: 2},
        xaxis: {categories, labels: {show: true, style: {colors: Array(categories.length).fill(palette.radar), fontSize: narrow ? "10px" : "12px", fontWeight: 700}}},
        yaxis: {show: false, min: 0, max: 100, tickAmount: 4},
        plotOptions: {
            radar: {
                size: narrow ? 100 : 130, offsetX: 0, offsetY: 0,
                polygons: {
                    strokeColors: palette.grid, connectorColors: palette.grid,
                    fill: {colors: palette.polygons},
                },
            },
        },
        legend: {show: false},
        tooltip: {theme, y: {formatter: (_v, opts) => displayVals[opts?.dataPointIndex ?? 0] ?? String(_v)}},
    };
}
