import type {TeamPlayerGameScore} from "./league-matchup";

/** A missing source score reads as zero. An explicitly recorded zero still counts. */
export function playedGame(game: TeamPlayerGameScore): boolean {
    return !game.blind && !game.vacant && Number.isFinite(game.scratchScore) &&
        (game.hasRecordedScore || game.scratchScore > 0 || (game.frames?.length ?? 0) > 0);
}
