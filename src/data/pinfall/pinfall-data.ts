import {validateFrames} from "../utils/bowling-input";
import {sharedLoad} from "../utils/shared-load";
import type {LeagueTeamPlayerScore} from "../league/league-matchup";
import {fetchJson} from "../utils/fetch-json";
import {scorePracticeFrames} from "../practice/practice-frames";

export type PinNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export const FIRST_PINFALL_LEAGUE_ID = "2627-winter-beer";
export type PinState = 0 | 1 | 2; // down on first ball, left standing, picked up on second ball
export type PinDeck = PinState[];

export interface PinfallEntry {
    leagueId: string;
    teamId: string;
    week: number;
    date: string;
    playerId: string;
    playerName: string;
    games: {frames: {rolls: string[]; standing: PinNumber[]; converted: PinNumber[]}[]}[];
}

export interface PinfallFile {version: 1; entries: PinfallEntry[]}

export const EMPTY_DECK = (): PinDeck => Array<PinState>(10).fill(0);

function rollPins(mark: string | undefined, first = 0): number | null {
    if (!mark) return null;
    if (mark === "X") return 10;
    if (mark === "/") return 10 - first;
    if (mark === "-" || mark === "F") return 0;
    const value = Number(mark.replace(/S$/, ""));
    return Number.isInteger(value) && value >= 0 && value <= 10 ? value : null;
}

export function expectedPinCounts(rolls: string[]): {standing: number; converted: number | null} | null {
    const first = rollPins(rolls[0]);
    if (first === null) return null;
    if (first === 10) return {standing: 0, converted: 0};
    return {standing: 10 - first, converted: rollPins(rolls[1], first)};
}

export function deckIssue(deck: PinDeck, rolls: string[]): string | null {
    const expected = expectedPinCounts(rolls);
    if (!expected || deck.length !== 10 || deck.some(value => value !== 0 && value !== 1 && value !== 2)) return "Frame data is unavailable.";
    const standing = deck.filter(value => value > 0).length;
    const converted = deck.filter(value => value === 2).length;
    if (standing !== expected.standing) return `Mark ${expected.standing} pin${expected.standing === 1 ? "" : "s"} left after the first ball.`;
    if (expected.converted !== null && converted !== expected.converted) return `Mark ${expected.converted} pin${expected.converted === 1 ? "" : "s"} hit on the second ball.`;
    return null;
}

export function entryFromDecks(identity: Omit<PinfallEntry, "games">, player: LeagueTeamPlayerScore, decks: PinDeck[][]): PinfallEntry {
    if (player.player !== identity.playerId || player.games.length !== 3 || decks.length !== 3) throw new Error("Select a matching three-game bowler.");
    const games = player.games.map((game, gameIndex) => {
        if (game.inFrames.length !== 10 || decks[gameIndex]?.length !== 10) throw new Error(`Game ${gameIndex + 1} needs ten frames.`);
        return {frames: game.inFrames.map((rolls, frameIndex) => {
            const deck = decks[gameIndex][frameIndex];
            const issue = deckIssue(deck, rolls);
            if (issue) throw new Error(`Game ${gameIndex + 1}, frame ${frameIndex + 1}: ${issue}`);
            return {rolls: [...rolls], standing: deck.flatMap((state, index) => state > 0 ? [(index + 1) as PinNumber] : []), converted: deck.flatMap((state, index) => state === 2 ? [(index + 1) as PinNumber] : [])};
        })};
    });
    return {...identity, games};
}

export function pinfallKey(entry: Pick<PinfallEntry, "leagueId" | "teamId" | "week" | "playerId">): string {
    return `${entry.leagueId}/${entry.teamId}/${entry.week}/${entry.playerId}`;
}

/** A night remains open through seven local calendar days after it was bowled. */
export function pinfallNightIsOpen(date: string, now = new Date()): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
    const cutoffDate = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, "0")}-${String(cutoff.getDate()).padStart(2, "0")}`;
    return date >= cutoffDate;
}

function beerLeagueOrder(id: string): number | null {
    const match = /^(\d{2})(\d{2})-(fall|winter|summer)-beer$/.exec(id);
    if (!match || (Number(match[1]) + 1) % 100 !== Number(match[2])) return null;
    const term = {fall: 0, winter: 1, summer: 2}[match[3] as "fall" | "winter" | "summer"];
    return Number(match[1]) * 3 + term;
}

/** Keep the older beer leagues out of the input once a starting league is selected. */
export function pinfallLeagueIsOnOrAfter(leagueId: string | undefined, firstLeagueId: string): boolean {
    const order = beerLeagueOrder(leagueId ?? "");
    const firstOrder = beerLeagueOrder(firstLeagueId);
    return order !== null && firstOrder !== null && order >= firstOrder;
}

export function preferredPinfallScores(entries: PinfallEntry[], playerId: string, binBinDate?: string): {entry: PinfallEntry; scores: number[]} | null {
    const entry = entries.filter(item => item.playerId === playerId).sort((a, b) => b.date.localeCompare(a.date))[0];
    if (!entry || (binBinDate && entry.date < binBinDate)) return null;
    try { return {entry, scores: entry.games.map(game => scorePracticeFrames(game.frames.map(frame => frame.rolls.map(mark => mark === "10" ? "X" : mark).join(""))).score)}; }
    catch { return null; }
}

export function appendPinfallEntries(published: PinfallFile, entries: PinfallEntry[]): PinfallFile {
    validatePinfallFile(published);
    const existing = new Set(published.entries.map(pinfallKey));
    for (const entry of entries) {
        if (!pinfallLeagueIsOnOrAfter(entry.leagueId, FIRST_PINFALL_LEAGUE_ID)) throw new Error("Pinfall input begins with the Winter 2026–27 beer league.");
        if (existing.has(pinfallKey(entry))) throw new Error(`${entry.playerName} already has published pin leaves for week ${entry.week}. Existing data cannot be overwritten.`);
    }
    const file: PinfallFile = {version: 1, entries: [...published.entries, ...entries].sort((a, b) => a.date.localeCompare(b.date) || a.teamId.localeCompare(b.teamId) || a.playerId.localeCompare(b.playerId))};
    return validatePinfallFile(file);
}

export function validatePinfallFile(value: unknown): PinfallFile {
    const file = value as PinfallFile;
    if (!file || file.version !== 1 || !Array.isArray(file.entries) || file.entries.length > 2000) throw new Error("Published pin leaves are invalid.");
    const keys = new Set<string>();
    for (const entry of file.entries) {
        if (!entry || typeof entry.leagueId !== "string" || typeof entry.teamId !== "string" || !Number.isInteger(entry.week) || entry.week < 1 || typeof entry.playerId !== "string" || typeof entry.playerName !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date) || entry.games?.length !== 3) throw new Error("Pin leave entry identity is invalid.");
        const key = pinfallKey(entry);
        if (keys.has(key)) throw new Error("Duplicate pin leave entry: " + key);
        keys.add(key);
        for (const game of entry.games) {
            if (!Array.isArray(game.frames) || game.frames.length !== 10) throw new Error("Pin leave game needs ten frames.");
            validateFrames(game.frames.map(frame => frame.rolls));
            for (const frame of game.frames) {
                if (!Array.isArray(frame.rolls) || !Array.isArray(frame.standing) || !Array.isArray(frame.converted)) throw new Error("Pin leave frame is invalid.");
                const deck = EMPTY_DECK();
                for (const pin of frame.standing) {
                    if (!Number.isInteger(pin) || pin < 1 || pin > 10 || deck[pin - 1] !== 0) throw new Error("Invalid standing pin.");
                    deck[pin - 1] = 1;
                }
                for (const pin of frame.converted) {
                    if (!Number.isInteger(pin) || pin < 1 || pin > 10 || deck[pin - 1] !== 1) throw new Error("Invalid converted pin.");
                    deck[pin - 1] = 2;
                }
                const issue = deckIssue(deck, frame.rolls);
                if (issue) throw new Error("Pin leave frame conflicts with BinBin rolls: " + issue);
            }
        }
    }
    return file;
}

export async function publishedPinfall(): Promise<PinfallFile> {
    const url = `${import.meta.env.BASE_URL}data/pinfall-leaves.json`;
    return sharedLoad("published-pinfall", url, async () =>
        validatePinfallFile(await fetchJson(url, {validateFrameScores: false})));
}
