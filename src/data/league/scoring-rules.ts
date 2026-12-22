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

import { calculatePercentageHandicap } from "./handicap";
import {
type GameScore,LeagueTeamScore,
MatchupGameScore,TeamScore
} from "./league-matchup";
import { LeagueScoringRules,VacantOrAbsentOpponentScoring } from "./league-setup-config";

// ---------------------------------------------------------------------------------------------------------------------
// Interfaces and Implementations
// ---------------------------------------------------------------------------------------------------------------------

export interface HandicapCalculator {
    calculateAverge(games: GameScore[], carryOverPins?: number, carryOverGames?: number): number;
    calculateHandicap(average: number): number;
}

class ZeroHandicapCalculator implements HandicapCalculator {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    calculateHandicap(_average: number): number {
        return 0;
    }

    calculateAverge(games: GameScore[], carryOverPins?: number, carryOverGames?: number): number {
        let pinFall = games.reduce((accum, g) => accum + g.scratchScore, 0);
        let gameCount = games.length;
        if (carryOverPins && carryOverGames) {
            pinFall += carryOverPins;
            gameCount += carryOverGames;
        }
        return pinFall / gameCount;
    }
}

class PercentAverageToTargetHandicapCapculator extends ZeroHandicapCalculator implements HandicapCalculator {
    targetPins: number;
    pctToTarget: number;

    constructor(targetPins: number, pctToTarget: number) {
        super();
        this.targetPins = targetPins;
        this.pctToTarget = pctToTarget;
    }

    calculateHandicap(average: number): number {
        return calculatePercentageHandicap(average, this.targetPins, this.pctToTarget);
    }
}

export interface PointsCalculator {
    assignPoints(teamScoreA: LeagueTeamScore, teamScoreB: TeamScore): void;
    assignVacantOrAbsentOpponentPoints(teamScoreA: LeagueTeamScore, isVacantTeam: boolean, isAbsentTeam: boolean): void;
}

export class PpgPpsPointsCalculator implements PointsCalculator {
    pointsOnGameWin: number;
    pointsOnSeriesWin: number;
    pointsOnGameTie: number;
    pointsOnSeriesTie: number;
    vacantOpponentScoring?: VacantOrAbsentOpponentScoring;
    absentOpponentScoring?: VacantOrAbsentOpponentScoring;
    zeroHandicapCalculator: HandicapCalculator = new ZeroHandicapCalculator();

    constructor(pointsOnGameWin: number, pointsOnGameTie: number, pointsOnSeriesWin: number, pointsOnSeriesTie: number,
                vacantOpponentScoring?: VacantOrAbsentOpponentScoring, absentOpponentScoring?: VacantOrAbsentOpponentScoring) {
        this.pointsOnGameWin = pointsOnGameWin;
        this.pointsOnGameTie = pointsOnGameTie;
        this.pointsOnSeriesWin = pointsOnSeriesWin;
        this.pointsOnSeriesTie = pointsOnSeriesTie;
        this.vacantOpponentScoring = vacantOpponentScoring;
        this.absentOpponentScoring = absentOpponentScoring;
    }

    assignVacantOrAbsentOpponentPoints(teamScoreA: LeagueTeamScore, isVacantTeam: boolean, isAbsentTeam: boolean): void {
        if (isAbsentTeam) {
            this.assignVacantOrAbsentOpporentPoints(teamScoreA, this.absentOpponentScoring);
        } else if (isVacantTeam) {
            this.assignVacantOrAbsentOpporentPoints(teamScoreA, this.vacantOpponentScoring);
        }
    }

    private assignVacantOrAbsentOpporentPoints(teamScoreA: LeagueTeamScore, scoringRules?: VacantOrAbsentOpponentScoring) {
        if (scoringRules?.allowed) {
            if (scoringRules.scoringType === "FORFEIT") {
                // Team gets all the points
                teamScoreA.games.forEach(ga => ga.pointsWon = this.pointsOnGameWin);
                teamScoreA.series.pointsWon = this.pointsOnSeriesWin;
            } else if (scoringRules.scoringType === "POINTS_WITHIN_AVG" && scoringRules.pointsWithinAverageConfig) {
                let targetScore = 0;
                teamScoreA.playerScores.forEach((ps) => {
                    targetScore += ps.enteringHdcp;
                    if (ps.hdcpSettingDay) {
                        // TODO Refactor this to remove handicap calculator dependency when this gets moved to the backend
                        targetScore += this.zeroHandicapCalculator.calculateAverge(ps.games);
                    } else {
                        targetScore += ps.enteringAverage;
                    }
                })
                targetScore -= scoringRules.pointsWithinAverageConfig.pointsWithinTeamAverage;

                teamScoreA.absentVacantHdcpGameTarget = targetScore;
                teamScoreA.absentVacantHdcpSeriesTarget = targetScore * teamScoreA.games.length;

                teamScoreA.games.forEach(ga => {
                    if (ga.hdcpScore >= targetScore) {
                        ga.pointsWon = this.pointsOnGameWin;
                    }
                });
                if (teamScoreA.series.hdcpScore >= (targetScore * teamScoreA.games.length)) {
                    teamScoreA.series.pointsWon = this.pointsOnSeriesWin;
                }
            } else {
                console.error("Unable to assign points for team against absent or vacant ooponent due to invalid or missing config: ", scoringRules);
                throw new Error("Unable to assign points for team against absent or vacant ooponent due to invalid or missing config.");
            }
        }
        // If scoring is not allowed team will get 0 points
    }

    assignPoints(teamScoreA: TeamScore, teamScoreB: TeamScore) {
        teamScoreA.games.forEach((ga: MatchupGameScore, i: number) => {
            const gb = teamScoreB.games[i];
            if (ga.hdcpScore == gb.hdcpScore) {
                ga.pointsWon = this.pointsOnGameTie;
                gb.pointsWon = this.pointsOnGameTie;
            } else if (ga.hdcpScore > gb.hdcpScore) {
                ga.pointsWon = this.pointsOnGameWin;
            } else {
                gb.pointsWon = this.pointsOnGameWin;
            }
        });
        if (teamScoreA.series.hdcpScore == teamScoreB.series.hdcpScore) {
            teamScoreA.series.pointsWon = this.pointsOnSeriesTie;
            teamScoreB.series.pointsWon = this.pointsOnSeriesTie;
        } else if (teamScoreA.series.hdcpScore > teamScoreB.series.hdcpScore) {
            teamScoreA.series.pointsWon = this.pointsOnSeriesWin;
        } else {
            teamScoreB.series.pointsWon = this.pointsOnSeriesWin;
        }
    }
}

// ---------------------------------------------------------------------------------------------------------------------
// Factories
// ---------------------------------------------------------------------------------------------------------------------

export function selectHandicapCalculator(leagueScoringRules: LeagueScoringRules | undefined): HandicapCalculator {
    const type = leagueScoringRules?.handicap?.type;
    if (type) {
        if (type === "NONE") {
            return new ZeroHandicapCalculator();
        } else if (type === "PCT_AVG_TO_TGT" && leagueScoringRules.handicap?.pctAvgToTargetConfig) {
            const config = leagueScoringRules.handicap.pctAvgToTargetConfig;
            return new PercentAverageToTargetHandicapCapculator(config.target, config.pctToTarget)
        }
    }
    console.debug("Missing or incorrect handicap calcualtor config, returning Zero Handicap Calculator", leagueScoringRules?.handicap);
    return new ZeroHandicapCalculator();
}

export function selectPointsCalculator(leagueScoringRules: LeagueScoringRules | undefined): PointsCalculator {
    const type = leagueScoringRules?.pointScoring?.matchupPointScoringRule;
    if (type) {
        if (type === "PPG_PPS" && leagueScoringRules.pointScoring?.ppgPpsMatchupPointScoringConfig) {
            const config = leagueScoringRules.pointScoring.ppgPpsMatchupPointScoringConfig;
            return new PpgPpsPointsCalculator(config.pointsPerGame, config.pointsPerGameOnTie, config.pointsPerSeries, config.pointsPerSeriesOnTie,
                leagueScoringRules.pointScoring.vacantOpponentScoring, leagueScoringRules.pointScoring.absentOpponentScoring);
        }
    }
    console.debug("Missing or incorrect League Points Calculator, returning O points assignment", leagueScoringRules?.pointScoring);
    return new PpgPpsPointsCalculator(0, 0, 0, 0, undefined, undefined);
}
