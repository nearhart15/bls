import {EMPTY_DECK, type PinDeck} from "./pinfall-data";

export interface PinfallRegion {x: number; y: number; width: number; height: number}

// Pin centers in the scorecard app's triangular, ten-pin diagram.
export const PIN_POINTS: readonly (readonly [number, number])[] = [
    [26, 39], [19, 28], [32, 28], [13, 16], [26, 16], [39, 16],
    [9, 6], [20, 6], [32, 6], [44, 6],
];

/** Starting alignment for a full three-game scorecard screenshot; each row can be adjusted. */
export function suggestedRegions(width: number, height: number): PinfallRegion[] {
    return [335, 519, 702].map(top => ({
        x: width * 4 / 590,
        y: height * top / 1280,
        width: width * 584 / 590,
        height: height * 50 / 1280,
    }));
}

function readDeck(pixels: ImageData): PinDeck {
    const deck = EMPTY_DECK();
    for (const [pin, [cx, cy]] of PIN_POINTS.entries()) {
        let green = 0;
        let dark = 0;
        for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
            if (dx * dx + dy * dy > 25) continue;
            const x = cx + dx, y = cy + dy;
            if (x < 0 || y < 0 || x >= pixels.width || y >= pixels.height) continue;
            const offset = (y * pixels.width + x) * 4;
            const red = pixels.data[offset], g = pixels.data[offset + 1], blue = pixels.data[offset + 2];
            if (g > red * 1.3 && g > blue * 1.12 && g > 65) green++;
            if ((red + g + blue) / 3 < 75) dark++;
        }
        deck[pin] = green >= 10 ? 2 : dark >= 8 ? 1 : 0;
    }
    return deck;
}

/** Reads colored and outlined pin dots. The user checks every suggested deck against BinBin rolls. */
export function readPinfallPhoto(bitmap: ImageBitmap, regions: PinfallRegion[]): PinDeck[][] {
    if (regions.length !== 3) throw new Error("Mark all three game rows first.");
    return regions.map(region => {
        if (region.width < 100 || region.height < 8) throw new Error("Select the ten pin diagrams across each game row.");
        const frameWidth = region.width / 10.6;
        return Array.from({length: 10}, (_, frame) => {
            const cell = document.createElement("canvas");
            cell.width = 55;
            cell.height = 50;
            const context = cell.getContext("2d", {willReadFrequently: true});
            if (!context) throw new Error("Photo canvas is unavailable.");
            context.drawImage(bitmap, region.x + frame * frameWidth, region.y, frameWidth, region.height, 0, 0, 55, 50);
            return readDeck(context.getImageData(0, 0, 55, 50));
        });
    });
}
