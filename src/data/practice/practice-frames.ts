import {accumulateFrameScores, buildFrames} from "../league/frame-scoring";
import {validateFrames, scoreTokens} from "../utils/bowling-input";

export interface PracticeGameScore {
    frames: string[][];
    score: number;
}

/** Parse one complete game's frame marks as shown on a bowling score sheet. */
export function scorePracticeFrames(values: string[]): PracticeGameScore {
    if (values.length !== 10) throw new Error("Enter exactly ten frames.");
    const frames = values.map((value, index) => {
        const input = value.toUpperCase().replace(/\s+/g, "");
        try { return scoreTokens(input); }
        catch { throw new Error("Check frame " + (index + 1) + ". Use X, /, -, F, or pin numbers."); }
    });
    validateFrames(frames);
    const score = accumulateFrameScores(buildFrames(frames));
    return {frames, score};
}
