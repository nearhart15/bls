import {accumulateFrameScores, buildFrames} from "../league/frame-scoring";
import {validateFrames} from "../utils/bowling-input";

export interface PracticeGameScore {
    frames: string[][];
    score: number;
}

/** Parse one complete game's frame marks as shown on a bowling score sheet. */
export function scorePracticeFrames(values: string[]): PracticeGameScore {
    if (values.length !== 10) throw new Error("Enter exactly ten frames.");
    const frames = values.map((value, index) => {
        const input = value.toUpperCase().replace(/\s+/g, "");
        const tokens = input.match(/10|[0-9]S?|[XF/-]/g) ?? [];
        if (!input || tokens.join("") !== input) throw new Error(`Check frame ${index + 1}. Use X, /, -, F, or pin numbers.`);
        return tokens.map(token => token === "10" ? "X" : token);
    });
    try { validateFrames(frames); }
    catch (error) { if (error instanceof Error) throw error; throw new Error("Check the frame marks.", {cause: error}); }
    const score = accumulateFrameScores(buildFrames(frames));
    return {frames, score};
}
