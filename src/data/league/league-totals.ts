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
import { type LeagueAccolade,LeagueDetails } from "./league-details";
import {
LeagueTeamPlayerScore,TeamPlayerGameScore
} from "./league-matchup";
import { LeagueBowlingDays } from "./league-setup-config";
import { LeaguePlayerStats,TeamStats,type TrackedLeagueTeam } from "./league-team-details";
import { calculatePlayerStats } from "../player/player-stats-calculator";
import type { HandicapCalculator } from "./scoring-rules";
export function rollupTeamScoresAndPoints(team: TrackedLeagueTeam) {
    let pointsWon = 0;
    let pointsLost = 0;
    let teamScratch = 0;
    let highGame = 0;
    let highSeries = 0;
    let lowGame: number = Number.MAX_SAFE_INTEGER;
    let lowSeries: number = Number.MAX_SAFE_INTEGER;
    team.matchups.forEach((matchup) => {
        pointsWon += matchup.pointsWonLost[0];
        pointsLost += matchup.pointsWonLost[1];
        if (matchup.scores) {
            const scores = matchup.scores;
            teamScratch += scores.series.effectiveScratchScore;
            if (scores.series.effectiveScratchScore > highSeries) {
                highSeries = scores.series.effectiveScratchScore;
            }
            if (scores.series.effectiveScratchScore < lowSeries) {
                lowSeries = scores.series.effectiveScratchScore;
            }
            scores.games.forEach((game) => {
                if (game.effectiveScratchScore > highGame) {
                    highGame = game.effectiveScratchScore;
                }
                if (game.effectiveScratchScore < lowGame) {
                    lowGame = game.effectiveScratchScore;
                }
            })
        }
    })
    team.pointsWonLost = [pointsWon, pointsLost];
    team.teamStats = new TeamStats();
    team.teamStats.scratchPins = teamScratch;
    team.teamStats.highGame = highGame;
    team.teamStats.highSeries = highSeries;
    team.teamStats.lowGame = lowGame;
    team.teamStats.lowSeries = lowSeries;
}

export function recordSeriesOverAverage(best: LeagueAccolade, score: LeagueTeamPlayerScore, when: LeagueAccolade["when"]) {
    if (score.hdcpSettingDay || score.enteringAverage <= 0 || !score.games.length || !score.games.every(playedGame)) return;
    const baseline = score.enteringAverage * score.games.length;
    const surplus = score.series.scratchScore - baseline;
    if (surplus <= best.howMuch) return;
    best.who = score.player ?? "UNKNOWN";
    best.when = when;
    best.howMuch = surplus;
    best.description = [score.series.scratchScore, "-", baseline, "=", surplus].join(" ");
}

export function calculateLeaguePlayerStats(team: TrackedLeagueTeam, hdcpCalculator: HandicapCalculator, bowlingDays: LeagueBowlingDays | undefined) {
  team.roster.forEach((player) => {
      const playerGames: TeamPlayerGameScore[][] = [];
      team.matchups.forEach((matchup) => {
          const games = matchup.scores?.playerScores.find(ps => ps.player == player.id);
          if (games) {
              playerGames.push(games.games);
          }
      })

      const playerStats = new LeaguePlayerStats();
      // Compute common game stats
      calculatePlayerStats(playerGames, playerStats);

      // Compute League Player Stats
      if (playerStats.gameStats.average > 0 || player.carryOverStats) {
          playerStats.leaguePinfall = playerStats.pinfall;
          playerStats.leagueGames = playerStats.gameStats.count;
          playerStats.leagueAverage = playerStats.gameStats.average;

          // Handle carry over stats from previous half league season
          if (player.carryOverStats) {
              playerStats.leaguePinfall += player.carryOverStats.pins ?? 0;
              playerStats.leagueGames += player.carryOverStats.games ?? 0;

              if (playerStats.leagueGames > 0) {
                  playerStats.leagueAverage = playerStats.leaguePinfall / playerStats.leagueGames;
              }

              if (player.carryOverStats.enteringHdcp && player.carryOverStats.enteringHdcp > 0) {
                  playerStats.leagueHandicap = player.carryOverStats.enteringHdcp;
              }
          }
      }
      if (playerStats.leagueAverage > 0) {
          playerStats.leagueHandicap = hdcpCalculator.calculateHandicap(playerStats.leagueAverage);
          const gamesPerSeries = bowlingDays?.gamesPerWeek ?? 3; // Default 3
          playerStats.averageBoosterSeries = Math.ceil(((Math.floor(playerStats.leagueAverage) + 1) * (playerStats.leagueGames + gamesPerSeries)) - playerStats.leaguePinfall);
      }

      const indGameOverAverage : LeagueAccolade = {type: "IND-GAME-OVER-AVERAGE", who: player.id ?? "UNKNOWN", when: undefined, howMuch: 0, description: ""};
      const indSeriesOverAverage : LeagueAccolade = {type: "IND-SERIES-OVER-AVERAGE", who: player.id ?? "UNKNOWN", when: undefined, howMuch: 0, description: ""};
      team.matchups.forEach((matchup) => {
          const playerScore = matchup.scores?.playerScores.find(ps => ps.player == player.id);
          if (playerScore?.enteringAverage) {
              const enteringAvg = playerScore.enteringAverage;
              playerScore.games.forEach((game) => {
                  if (game.scratchScore - enteringAvg > indGameOverAverage.howMuch) {
                      indGameOverAverage.howMuch = game.scratchScore - enteringAvg;
                      indGameOverAverage.when = matchup.bowlDate;
                      indGameOverAverage.description = String(game.scratchScore) + " - " + String(enteringAvg) + " = " + String(indGameOverAverage.howMuch);
                  }
              })
              recordSeriesOverAverage(indSeriesOverAverage, playerScore, matchup.bowlDate);
          }
      })
      if (indGameOverAverage.howMuch > 0) {
          playerStats.bestGameOverAverage = indGameOverAverage;
      }
      if (indSeriesOverAverage.howMuch > 0) {
          playerStats.bestSeriesOverAverage = indSeriesOverAverage;
      }

      player.playerStats = playerStats;
  })
}

export function gatherLeagueStatsAndLeaders(league: LeagueDetails) {
    // "IND-SCRATCH-GAME" | "IND-SCRATCH-SERIES" | "TEAM-SCRATCH-GAME" | "TEAM-SCRATCH-SERIES" | "IND-HIGH-AVERAGE" | "IND-GAME-OVER-AVERAGE" | "IND-SERIES-OVER-AVERAGE";
    const indScratchGame : LeagueAccolade = {type: "IND-SCRATCH-GAME", who: "", when: undefined, howMuch: 0, description: ""};
    const indScratchSeries : LeagueAccolade = {type: "IND-SCRATCH-SERIES", who: "", when: undefined, howMuch: 0, description: ""};
    const teamScratchGame : LeagueAccolade = {type: "TEAM-SCRATCH-GAME", who: "", when: undefined, howMuch: 0, description: ""};
    const teamScratchSeries : LeagueAccolade = {type: "TEAM-SCRATCH-SERIES", who: "", when: undefined, howMuch: 0, description: ""};
    const indHighAverage : LeagueAccolade = {type: "IND-HIGH-AVERAGE", who: "", when: undefined, howMuch: 0, description: ""};
    const indGameOverAverage : LeagueAccolade = {type: "IND-GAME-OVER-AVERAGE", who: "", when: undefined, howMuch: 0, description: ""};
    const indSeriesOverAverage : LeagueAccolade = {type: "IND-SERIES-OVER-AVERAGE", who: "", when: undefined, howMuch: 0, description: ""};

    league.teams.forEach((team) => {
        const teamId = team.id ?? "UNKNOWN";
        team.matchups.forEach(matchup => {
            if (matchup.scores) {
                const bowlDate = matchup.bowlDate;
                matchup.scores.games.forEach((teamGame) => {
                    if (teamGame.scratchScore > teamScratchGame.howMuch) {
                        teamScratchGame.who = teamId;
                        teamScratchGame.when = bowlDate;
                        teamScratchGame.howMuch = teamGame.scratchScore;
                    }
                })
                if (matchup.scores.series.scratchScore > teamScratchSeries.howMuch) {
                    teamScratchSeries.who = teamId;
                    teamScratchSeries.when = bowlDate;
                    teamScratchSeries.howMuch = matchup.scores.series.scratchScore
                }

                matchup.scores.playerScores.forEach((playerScore) => {
                    const player = playerScore.player ?? "UNKNOWN";
                    const hdcpSettingDay = playerScore.hdcpSettingDay;
                    const enteringAverage = playerScore.enteringAverage;
                    playerScore.games.forEach((game) => {
                        if (game.scratchScore > indScratchGame.howMuch) {
                            indScratchGame.who = player;
                            indScratchGame.when = bowlDate;
                            indScratchGame.howMuch = game.scratchScore;
                        }
                        if (!hdcpSettingDay && !game.blind && !game.vacant && (game.scratchScore - enteringAverage) > indGameOverAverage.howMuch) {
                            indGameOverAverage.who = player;
                            indGameOverAverage.when = bowlDate;
                            indGameOverAverage.howMuch = game.scratchScore - enteringAverage;
                            indGameOverAverage.description = String(game.scratchScore) + " - " + String(enteringAverage) + " = " + String(indGameOverAverage.howMuch);
                        }
                    });
                    if (playerScore.series.scratchScore > indScratchSeries.howMuch) {
                        indScratchSeries.who = player;
                        indScratchSeries.when = bowlDate;
                        indScratchSeries.howMuch = playerScore.series.scratchScore;
                    }
                    recordSeriesOverAverage(indSeriesOverAverage, playerScore, bowlDate);
                })
            }
        });
        team.roster.forEach((p) => {
            if (p.playerStats && p.playerStats.gameStats.average > indHighAverage.howMuch) {
                indHighAverage.who = p.id ?? "UNKNOWN";
                indHighAverage.howMuch = p.playerStats.gameStats.average;
            }
        })
    })
    league.leagueAccolades.push(indScratchGame, indScratchSeries, teamScratchGame, teamScratchSeries, indGameOverAverage, indSeriesOverAverage, indHighAverage);
}
