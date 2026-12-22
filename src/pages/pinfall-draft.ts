import type { TrackedLeagueTeam } from "../data/league/league-team-details";
import type { LeagueMatchup } from "../data/league/league-matchup";
import { LeagueTeamPlayerScore, TeamPlayerGameScore } from "../data/league/league-matchup";
import { scorePracticeFrames } from "../data/practice/practice-frames";
import {
  entryFromDecks,
  validatePinfallFile,
  EMPTY_DECK,
  pinfallNightIsOpen,
  type PinDeck,
  type PinfallEntry,
} from "../data/pinfall/pinfall-data";
import { readPinfallPhoto, type PinfallRegion } from "../data/pinfall/pinfall-photo";

export interface Draft {
  file?: File;
  regions: PinfallRegion[];
  decks: PinDeck[][] | null;
  marks: string[][];
  reviewedGames: boolean[];
  confirmed: boolean;
}

export function playerFromMarks(playerId: string, draft: Draft | undefined): LeagueTeamPlayerScore {
  const result = new LeagueTeamPlayerScore();
  result.player = playerId;
  result.games = [0, 1, 2].map((gameIndex) => {
    const game = new TeamPlayerGameScore();
    try {
      const scored = scorePracticeFrames(draft?.marks[gameIndex] ?? []);
      game.inFrames = scored.frames;
      game.scratchScore = scored.score;
    } catch {
      game.inFrames = Array.from({ length: 10 }, () => []);
    }
    return game;
  });
  return result;
}

export function downloadEntries(entries: PinfallEntry[]) {
  const file = validatePinfallFile({ version: 1, entries });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(file)], { type: "application/json" }));
  link.download = "pinfall-week-" + entries[0].week + ".json";
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(link.href);
  }, 1000);
}

export async function importDrafts(
  file: File,
  drafts: Record<string, Draft>,
  leagueId: string,
  teamId: string,
  week: number,
  matchup: LeagueMatchup,
  playerChoices: readonly { id?: string }[],
  scoredPlayers: LeagueTeamPlayerScore[],
) {
  if (file.size > 256 * 1024) throw new Error("Choose a pinfall export smaller than 256 KiB.");
  const { entries } = validatePinfallFile(JSON.parse(await file.text()) as unknown);
  if (!entries.length || entries.length + Object.keys(drafts).length > 4)
    throw new Error("Review one to four bowlers at a time.");
  const next = { ...drafts };
  const date = (matchup.bowlDate ?? matchup.scheduledDate)?.format("YYYY-MM-DD");
  for (const entry of entries) {
    const id = entry.playerId;
    if (
      entry.leagueId !== leagueId ||
      entry.teamId !== teamId ||
      entry.week !== week ||
      entry.date !== date ||
      !pinfallNightIsOpen(entry.date) ||
      !playerChoices.some((row) => row.id === id) ||
      next[id]
    ) {
      throw new Error(
        "Check the selected night, team and roster. Existing drafts and published scores cannot be replaced.",
      );
    }
    const recorded = scoredPlayers.find((row) => row.player === id);
    const marks = entry.games.map((game) =>
      game.frames.map((frame) => frame.rolls.map((mark) => (mark === "10" ? "X" : mark)).join("")),
    );
    const decks = entry.games.map((game) =>
      game.frames.map((frame) => {
        const deck = EMPTY_DECK();
        for (const pin of frame.standing) deck[pin - 1] = 1;
        for (const pin of frame.converted) deck[pin - 1] = 2;
        return deck;
      }),
    );
    if (recorded) {
      const expected = recorded.games.map((game) =>
        game.inFrames.map((frame) => frame.map((mark) => (mark === "10" ? "X" : mark)).join("")),
      );
      if (JSON.stringify(marks) !== JSON.stringify(expected))
        throw new Error("Imported scores differ from the recorded games.");
    }
    next[id] = { regions: [], decks, marks, reviewedGames: [false, false, false], confirmed: false };
  }
  return { next, entries };
}

export function photoDecks(bitmap: ImageBitmap, draft: Draft, player?: LeagueTeamPlayerScore) {
  const decks = readPinfallPhoto(bitmap, draft.regions);
  if (player)
    player.games.forEach((game, gameIndex) => {
      game.inFrames.forEach((rolls, frameIndex) => {
        if (rolls[0] === "X") decks[gameIndex][frameIndex] = EMPTY_DECK();
      });
    });
  return decks;
}

export async function photoMarks(bitmap: ImageBitmap, draft: Draft, onGame: (game: number) => void) {
  const { readPhotoFrameRow } = await import("../data/practice/practice-photo-ocr");
  const marks: string[][] = [];
  for (const region of draft.regions) {
    marks.push(
      await readPhotoFrameRow(
        bitmap,
        bitmap.width,
        bitmap.height,
        { x: region.x, y: region.y + region.height * 1.05, width: region.width, height: region.height * 0.55 },
        (frame) => {
          if (frame === 1) onGame(marks.length + 1);
        },
      ),
    );
  }
  return marks;
}

export function confirmedEntries(
  drafts: Record<string, Draft>,
  scoredPlayers: LeagueTeamPlayerScore[],
  leagueId: string,
  team: TrackedLeagueTeam,
  matchup: LeagueMatchup,
) {
  if (!team.id) throw new Error("Choose a team before exporting.");
  const entries: PinfallEntry[] = Object.entries(drafts)
    .filter(([, item]) => item.confirmed)
    .map(([id, item]) => {
      const matched = scoredPlayers.find((row) => row.player === id) ?? playerFromMarks(id, item);
      if (!matched || !item.decks) throw new Error(`Recheck ${id} before exporting.`);
      return entryFromDecks(
        {
          leagueId,
          teamId: team.id!,
          week: matchup.week,
          date: matchup.bowlDate?.format("YYYY-MM-DD") ?? matchup.scheduledDate?.format("YYYY-MM-DD") ?? "",
          playerId: id,
          playerName: team.roster.find((row) => row.id === id)?.name ?? id,
        },
        matched,
        item.decks,
      );
    });
  if (!entries.length) throw new Error("Confirm at least one bowler first.");
  if (entries.some((entry) => !pinfallNightIsOpen(entry.date)))
    throw new Error("The selected night is no longer open.");
  return entries;
}
