import moment, {type Moment} from "moment";
import type {BeerLeagueData} from "../../../data/league/beer-sheet";
import type {TrackedLeagueTeam} from "../../../data/league/league-team-details";
import {normalizedTeamName} from "../../../data/league/league-comparison";
import type {LeagueMatchup} from "../../../data/league/league-matchup";

function hasRecordedResults(matchup: LeagueMatchup): boolean {
    return (matchup.scores?.playerScores.length ?? 0) > 0 || (matchup.scores?.games.length ?? 0) > 0;
}

// Suppress only empty schedule placeholders after a matching published final.
export function publishedMatchups(team: TrackedLeagueTeam, sheet?: BeerLeagueData) {
    const final = sheet?.league;
    const week = final?.week;
    if (!week || week !== final.totalWeeks || !final.date ||
        !sheet?.standings.some(t => t.number === team.number && normalizedTeamName(t.name) === normalizedTeamName(team.name)))
        return team.matchups;
    const date = moment(final.date, ["MM/DD/YYYY", "YYYY-MM-DD"], true);
    if (!team.matchups.some(m => m.week === week && m.scheduledDate?.isSame(date, "day"))) return team.matchups;
    return team.matchups.filter(m => m.week <= week || m.opponent?.teamId !== "PENDING" ||
        m.lanes.some(lane => lane > 0) || hasRecordedResults(m) || m.resultsUnavailable ||
        Boolean(m.opponent.scores?.games.length));
}

/** Keep overdue results separate from the next date on the league schedule. */
export function matchupSchedule(matchups: LeagueMatchup[], today: Moment = moment()) {
    const scheduled = matchups
        .filter((matchup): matchup is LeagueMatchup & {scheduledDate: Moment} => Boolean(matchup.scheduledDate?.isValid()))
        .slice()
        .sort((a, b) => a.scheduledDate.valueOf() - b.scheduledDate.valueOf());
    const unscored = scheduled.filter(matchup => !hasRecordedResults(matchup));
    const nextMatchup = unscored.find(matchup => matchup.scheduledDate.isSameOrAfter(today, "day")) ?? null;
    const pendingMatchups = unscored.filter(matchup => matchup.scheduledDate.isBefore(today, "day"));
    const recorded = scheduled.filter(hasRecordedResults).sort((a, b) => {
        const aDate = a.bowlDate?.isValid() ? a.bowlDate : a.scheduledDate;
        const bDate = b.bowlDate?.isValid() ? b.bowlDate : b.scheduledDate;
        return aDate.valueOf() - bDate.valueOf();
    });
    const lastMatchup = recorded[recorded.length - 1] ?? null;
    return {nextMatchup, pendingMatchups, lastMatchup};
}
