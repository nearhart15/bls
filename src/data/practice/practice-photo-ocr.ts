import {createWorker, PSM} from "tesseract.js";

export interface PhotoSelection {x: number; y: number; width: number; height: number}

function cleanMark(raw: string, frame: number): string {
    const mark = raw.toUpperCase().replace(/[^X0-9/FS-]/g, "");
    if (frame < 9 && mark.includes("X")) return "X";
    return mark;
}

function contrast(canvas: HTMLCanvasElement): void {
    const context = canvas.getContext("2d", {willReadFrequently: true});
    if (!context) return;
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const values = new Uint8Array(pixels.data.length / 4);
    const histogram = new Uint32Array(256);
    for (let i = 0; i < values.length; i++) {
        const offset = i * 4;
        const value = Math.round(0.299 * pixels.data[offset] + 0.587 * pixels.data[offset + 1] + 0.114 * pixels.data[offset + 2]);
        values[i] = value;
        histogram[value]++;
    }
    const cutoff = Math.floor(values.length * 0.01);
    let seen = 0;
    let low = 0;
    let high = 255;
    for (let value = 0; value < 256; value++) { seen += histogram[value]; if (seen > cutoff) { low = value; break; } }
    seen = 0;
    for (let value = 255; value >= 0; value--) { seen += histogram[value]; if (seen > cutoff) { high = value; break; } }
    const range = Math.max(1, high - low);
    for (let i = 0; i < values.length; i++) {
        const value = (values[i] - low) * 255 / range >= 160 ? 255 : 0;
        const offset = i * 4;
        pixels.data[offset] = value;
        pixels.data[offset + 1] = value;
        pixels.data[offset + 2] = value;
        pixels.data[offset + 3] = 255;
    }
    context.putImageData(pixels, 0, 0);
}

/** Read one selected ten-frame row. The caller must show every result for correction. */
export async function readPhotoFrameRow(bitmap: ImageBitmap, imageWidth: number, imageHeight: number, selection: PhotoSelection, progress: (frame: number) => void): Promise<string[]> {
    const base = import.meta.env.BASE_URL;
    const worker = await createWorker("eng", 1, {
        workerPath: `${base}ocr/worker.min.js`,
        corePath: `${base}ocr/core`,
        langPath: `${base}ocr`,
        workerBlobURL: false,
        gzip: false,
        cacheMethod: "none",
    });
    try {
        await worker.setParameters({tessedit_pageseg_mode: PSM.SINGLE_WORD, tessedit_char_whitelist: "Xx0123456789/-F"});
        const sourceX = selection.x * bitmap.width / imageWidth;
        const sourceY = selection.y * bitmap.height / imageHeight;
        const sourceWidth = selection.width * bitmap.width / imageWidth;
        const sourceHeight = selection.height * bitmap.height / imageHeight;
        const marks: string[] = [];
        const running: (number | null)[] = [];
        for (let frame = 0; frame < 10; frame++) {
            progress(frame + 1);
            const cell = document.createElement("canvas");
            cell.width = 240;
            cell.height = 200;
            cell.getContext("2d")?.drawImage(bitmap, sourceX + sourceWidth * frame / 10, sourceY, sourceWidth / 10, sourceHeight, 0, 0, cell.width, cell.height);
            contrast(cell);
            const result = await worker.recognize(cell);
            marks.push(cleanMark(result.data.text, frame));
        }
        await worker.setParameters({tessedit_char_whitelist: "0123456789"});
        for (let frame = 0; frame < 10; frame++) {
            const cell = document.createElement("canvas");
            cell.width = 240;
            cell.height = 156;
            cell.getContext("2d")?.drawImage(bitmap, sourceX + sourceWidth * frame / 10, sourceY + sourceHeight, sourceWidth / 10, sourceHeight * 0.8, 0, 0, cell.width, cell.height);
            contrast(cell);
            const result = await worker.recognize(cell);
            const digits = result.data.text.replace(/\D/g, "");
            running.push(/^\d{2,3}$/.test(digits) ? Number(digits) : null);
        }
        for (let frame = 1; frame < 10; frame++) {
            const previous = running[frame - 1];
            const current = running[frame];
            if (previous !== null && current !== null && current - previous === 30) marks[frame] = frame === 9 ? "XXX" : "X";
        }
        if (/^\d$/.test(marks[0]) && running[0] === 20 && marks[1] === "X") marks[0] += "/";
        return marks;
    } finally { await worker.terminate(); }
}
