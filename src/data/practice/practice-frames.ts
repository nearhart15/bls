import { accumulateFrameScores, buildFrames } from "../league/frame-scoring";
import { validateFrames, scoreTokens } from "../utils/bowling-input";

export interface PracticeGameScore {
  frames: string[][];
  score: number;
}

/** Parse one complete game's frame marks as shown on a bowling score sheet. */
export function scorePracticeFrames(values: string[]): PracticeGameScore {
  if (values.length !== 10) throw new Error("Enter exactly ten frames.");
  const frames = values.map((value, index) => {
    const input = value.toUpperCase().replace(/\s+/g, "");
    try {
      return scoreTokens(input);
    } catch {
      throw new Error(
        "Check frame " + (index + 1) + ". Use X, /, -, F, or pin numbers.",
      );
    }
  });
  validateFrames(frames);
  const score = accumulateFrameScores(buildFrames(frames));
  return { frames, score };
}

// Settle only frames with enough following rolls for their bonuses.
export function practicePreview(values: string[]) {
  const complete: string[] = [];
  for (const value of values) {
    if (!value.trim()) break;
    try {
      scorePracticeFrames([
        ...complete,
        value,
        ...Array<string>(9 - complete.length).fill("--"),
      ]);
    } catch {
      break;
    }
    complete.push(value);
    if (complete.length === 10) break;
  }
  const frames = buildFrames(
    scorePracticeFrames([
      ...complete,
      ...Array<string>(10 - complete.length).fill("--"),
    ]).frames,
  ).slice(0, complete.length);
  accumulateFrameScores(frames);
  let settled = frames.length;
  if (settled < 10) {
    const last = complete[complete.length - 1]?.toUpperCase().trim();
    if (last === "X" || last?.endsWith("/")) settled--;
    if (
      last === "X" &&
      complete[complete.length - 2]?.toUpperCase().trim() === "X"
    )
      settled--;
  }
  return {
    settled,
    score: frames[settled - 1]?.cumulativeScore ?? 0,
    pending: complete.length - settled,
  };
}
