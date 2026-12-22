/*
 * Copyright (c) 2025. Bindul Bhowmik
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { playedGame } from "./played-game";
import { blindPenalty } from "./blind-penalty";
import { accumulateFrameScores,buildFrames,isCleanGame,analyzeStrikes } from "./frame-scoring";
import { LeagueDetails } from "./league-details";
import {
Frame,LeagueMatchup,
LeagueTeamPlayerScore,MatchupGameScore,SeriesScore,
TeamPlayerGameScore
} from "./league-matchup";
import { LeagueScoringRules } from "./league-setup-config";
import { LeaguePlayer } from "./league-team-details";
import { selectHandicapCalculator,selectPointsCalculator,type HandicapCalculator,type PointsCalculator } from "./scoring-rules";
import { rollupTeamScoresAndPoints,calculateLeaguePlayerStats,gatherLeagueStatsAndLeaders } from "./league-totals";
export {accumulateFrameScores, buildFrames} from "./frame-scoring";
export {PpgPpsPointsCalculator} from "./scoring-rules";

function calculateFrameScores(playerGame: TeamPlayerGameScore, player?: LeaguePlayer) {

    // Build the Frame Objects
    playerGame.frames = buildFrames(playerGame.inFrames);

    // Calculate cumulative scores
    const scoreAccum = accumulateFrameScores(playerGame.frames); // Also sets the cumulative scores
    const strikeAnalysis = analyzeStrikes(playerGame.frames);
    for (const currFrame of playerGame.frames) {
        if (strikeAnalysis.turkeyFrames.has(currFrame.number)) currFrame.attributes.push("Turkey");
        if (strikeAnalysis.perfectFrames.has(currFrame.number)) currFrame.attributes.push("Perfect-Game");

        // Frame Attributes
        if (currFrame.ballScores.length > 1) {
            if (currFrame.ballScores[1][1] === "/") {
                if (currFrame.ballScores[0][1] === "-") {
                    currFrame.attributes.push("Gutter-Spare");
                } else if (currFrame.ballScores[0][1] === "S") {
                    currFrame.attributes.push("Split-Picked-Up");
                }
            }
            if (currFrame.number == 10 && currFrame.ballScores.length > 2) {
                if (currFrame.ballScores[2][1] === "/") {
                    if (currFrame.ballScores[1][1] === "-") {
                        currFrame.attributes.push("Gutter-Spare");
                    } else if (currFrame.ballScores[1][1] === "S") {
                        currFrame.attributes.push("Split-Picked-Up");
                    }
                }
            }
        }
        if (currFrame.number == 10) {
            if (isCleanGame(playerGame.frames)) {
                // Still a clean game if first ball is strike or second is spare
                currFrame.attributes.push("Clean-Game");
            }
            const parkingLotMin = player?.parkingLotThreshold ?? 100; // Default 100
            if (currFrame.cumulativeScore < parkingLotMin) {
                currFrame.attributes.push("Parking-Lot");
            }
        }
    }

    // Set the scratch for the game
    if (playerGame.scratchScore !== 0 && playerGame.scratchScore !== scoreAccum) {
        throw new Error("Supplied scratch score disagrees with frames");
    }
    if (playerGame.scratchScore == 0) {
        playerGame.scratchScore = scoreAccum;
    }
}

function setCrossPlayerFrameAttributes(matchup: LeagueMatchup) {
    const gameCount = matchup.scores?.games.length ?? 0;
    for (let i = 0; i < gameCount; i++) {
        const allPlayerFrames: Frame[][] = [];
        let missingFrames = false;
        matchup.scores?.playerScores.filter(ps => ps.games.length >= (i + 1)).forEach((playerScore) => {
            const gameScore = playerScore.games[i];
            if (!gameScore.blind && !gameScore.vacant) {
                if (gameScore.frames.length > 0) {
                    allPlayerFrames.push(gameScore.frames);
                } else {
                    missingFrames = true;
                }
            }
        });
        if (!missingFrames) {
            const playerCount = allPlayerFrames.length;
            for (let f = 0; f < 10; f++) {
                let xc = 0;
                for (let p = 0; p < playerCount; p++) {
                    if (allPlayerFrames[p][f].ballScores[0][1] === "X") {
                        xc++;
                    }
                }
                if (xc == playerCount) {
                    // Beer frame
                    for (let p = 0; p < playerCount; p++) {
                        allPlayerFrames[p][f].attributes.push("Star");
                    }
                } else if (xc == playerCount - 1) {
                    // Someone got hung
                    for (let p = 0; p < playerCount; p++) {
                        if (allPlayerFrames[p][f].ballScores[0][1] !== "X") {
                            allPlayerFrames[p][f].attributes.push("Hung");
                        }
                    }
                }
            }
        }
    }
}

function calculatePlayerScores(playerScore: LeagueTeamPlayerScore, hdcpCalculator: HandicapCalculator, scoringRules: LeagueScoringRules, player?: LeaguePlayer, penalty = scoringRules.blindPenalty?.defaultPenalty ?? 0) {
    // Handle frames
    for (const game of playerScore.games) {
        if (game.inFrames.length > 0) {
            calculateFrameScores(game, player);
        }
    }

    let hdcp = playerScore.enteringHdcp;
    if (hdcp == 0) {
        // Check if it is handicap setting day
        if (playerScore.hdcpSettingDay) {
            // TODO Handle Carry Over Pins
            hdcp = hdcpCalculator.calculateHandicap(hdcpCalculator.calculateAverge(playerScore.games));
        } else {
            hdcp = hdcpCalculator.calculateHandicap(playerScore.enteringAverage);
        }
        playerScore.enteringHdcp = hdcp;
    }

    // Update scores and series
    let seriesScratch = 0;
    let seriesEffectiveScratch = 0;
    let hdcpSeries = 0;
    let seriesHdcp = 0;
    playerScore.games.forEach(game => {
        game.hdcp = hdcp;
        if (game.blind) {
            // We don't have scratch score
            // Penalty is resolved from recorded absences by the league calculation pass.
            game.effectiveScratchScore = playerScore.enteringAverage - (scoringRules.blindPenalty?.allowed ? penalty : 0);
        } else if (game.vacant && scoringRules.vacancyScore?.allowed) {
            // Vacant position update handicap and score
            game.hdcp = scoringRules.vacancyScore.handicap ?? 0;
            game.effectiveScratchScore = scoringRules.vacancyScore.scratchScore ?? 0;
        } else {
            game.effectiveScratchScore = game.scratchScore;
        }
        game.hdcpScore = game.effectiveScratchScore + game.hdcp;
        seriesScratch += game.scratchScore;
        seriesEffectiveScratch += game.effectiveScratchScore;
        hdcpSeries += game.hdcpScore;
        seriesHdcp += game.hdcp;
    })

    // Update Series
    playerScore.series.scratchScore = seriesScratch;
    playerScore.series.effectiveScratchScore = seriesEffectiveScratch;
    playerScore.series.hdcp = seriesHdcp;
    playerScore.series.hdcpScore = hdcpSeries;
    const played = playerScore.games.filter(playedGame);
    playerScore.series.average = played.length ? played.reduce((sum, game) => sum + game.scratchScore, 0) / played.length : 0;
    playerScore.series.games = playerScore.games.length;
}

export function assignScoresAndPoints(matchup: LeagueMatchup, scoringRules: LeagueScoringRules, hdcpCalculator: HandicapCalculator, pointsCalculator: PointsCalculator, teamRoster: LeaguePlayer[], absences = new Map<string, {consecutive: number; total: number}>()): void {
    const teamScores = matchup.scores;
    const addGamesToSeries = (seriesScore: SeriesScore, matchupGames: MatchupGameScore[]) => {
        matchupGames.forEach(game => {
            seriesScore.scratchScore += game.scratchScore;
            seriesScore.effectiveScratchScore += game.effectiveScratchScore;
            seriesScore.hdcpScore += game.hdcpScore;
            seriesScore.hdcp += game.hdcp;
            seriesScore.games++;
        })
    }
    if (teamScores) {
        const getWithSetGameScores = (game: number) => {
            if (teamScores.games.length <= game) {
                for (let i = 0; i < (game - teamScores.games.length + 1); i++) {
                    teamScores.games.push(new MatchupGameScore());
                }
            }
            return teamScores.games[game];
        }

        // Set individual team scores
        teamScores.playerScores.forEach((playerScore) => {
            const player = teamRoster.find(p => p.id === playerScore.player);
            const key = playerScore.player ?? "";
            const previous = absences.get(key) ?? {consecutive: 0, total: 0};
            const missed = playerScore.games.length > 0 && playerScore.games.every(game => game.blind);
            const current = {consecutive: missed ? previous.consecutive + 1 : 0, total: previous.total + (missed ? 1 : 0)};
            absences.set(key, current);
            const penalty = playerScore.games.some(game => game.blind) ? blindPenalty(scoringRules.blindPenalty, current.consecutive, current.total) : 0;
            calculatePlayerScores(playerScore, hdcpCalculator, scoringRules, player, penalty);
        })

        // Calculate Matchup Scores
        teamScores.playerScores.forEach((playerScore) => {
            playerScore.games.forEach((game, g) => {
                const matchupGame = getWithSetGameScores(g);
                matchupGame.scratchScore += game.scratchScore;
                matchupGame.effectiveScratchScore += game.effectiveScratchScore;
                matchupGame.hdcpScore += game.hdcpScore;
                matchupGame.hdcp += game.hdcp;
            })
        })

        // Sum Series
        addGamesToSeries(teamScores.series, teamScores.games);
    }

    if (matchup.opponent?.scores?.games.length) {
        // Preserve a recorded per-game handicap (for example when an opponent lineup changes mid-series).
        // Fall back to the matchup-level team handicap for older data that does not provide one per game.
        matchup.opponent.scores.games.forEach((game) => {
            if (!game.hasRecordedHandicap) {
                game.hdcp = matchup.opponent?.teamHdcp ?? 0;
            }
            game.effectiveScratchScore = game.scratchScore;
            game.hdcpScore = game.effectiveScratchScore + game.hdcp;
        })
        // Sum Series
        addGamesToSeries(matchup.opponent.scores.series, matchup.opponent.scores.games);
    }

    // Assign Points
    if (matchup.scores && matchup.opponent) {
        const opponent = matchup.opponent;
        if (opponent.absent || opponent.vacant) {
            pointsCalculator.assignVacantOrAbsentOpponentPoints(matchup.scores, opponent.vacant, opponent.absent);
        } else if (opponent.scores?.games.length) {
            pointsCalculator.assignPoints(matchup.scores, opponent.scores);
        }

        let pointsWon = 0;
        let pointsLost = 0;
        matchup.scores.games.forEach((game) => {
            pointsWon += game.pointsWon
        });
        pointsWon += matchup.scores.series.pointsWon;
        matchup.opponent.scores?.games.forEach((game) => {
            pointsLost += game.pointsWon;
        });
        pointsLost += matchup.opponent.scores?.series.pointsWon ?? 0;
        matchup.pointsWonLost = [pointsWon, pointsLost];
    }
}

export function decorateLeagueDetails (league : LeagueDetails) :LeagueDetails {
    const hdcpCalculator :HandicapCalculator = selectHandicapCalculator(league.scoringRules);
    const pointsCalculator : PointsCalculator = selectPointsCalculator(league.scoringRules);
    // Calculate scores and points
    const scoringRules: LeagueScoringRules = league.scoringRules ?? new LeagueScoringRules(); // Without scoring rules and an empty object to avoid errors, calculations will be off

    league.teams.forEach(team => {
        const absences = new Map<string, {consecutive: number; total: number}>();
        const chronological = [...team.matchups].sort((a,b) => ((a.bowlDate ?? a.scheduledDate)?.valueOf() ?? 0) - ((b.bowlDate ?? b.scheduledDate)?.valueOf() ?? 0));
        chronological.forEach((matchup) => {
            assignScoresAndPoints(matchup, scoringRules, hdcpCalculator, pointsCalculator, team.roster, absences);
            // Cross Player Frame Attributes
            setCrossPlayerFrameAttributes(matchup);
        })
        rollupTeamScoresAndPoints(team);
        // Player Stats
        calculateLeaguePlayerStats(team, hdcpCalculator, league.bowlingDays);
        // Update Team stats from player stats
        const teamStats = team.teamStats;
        if (teamStats) {
            let pc = 0;
            team.roster.forEach((p) => {
                if (pc < scoringRules.lineup && p.status == "REGULAR" && p.playerStats) {
                    const playerStats = p.playerStats;
                    teamStats.average += Math.floor(playerStats.gameStats.average);
                    teamStats.handicap += Math.floor(playerStats.leagueHandicap);
                    pc++;
                }
            });
        }
    })

    // League stats and leaders
    gatherLeagueStatsAndLeaders(league);

    return league;
}
