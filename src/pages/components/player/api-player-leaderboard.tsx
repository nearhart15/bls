import { descendingScore } from "../../../data/player/ranking";
import { useSearchParams } from "react-router";
import { useEligibility, thresholds } from "./directory-state";
import { LeaderboardPodium } from "./leaderboard-podium";
import { TeamFilter } from "../filters/team-filter";
import { type FC, useMemo, useState } from "react";
import { Form } from "react-bootstrap";
import { apiStats } from "../../../data/player/api-player-data";
import ErrorDisplay from "../error-display";
import Loader from "../loader";
import { usePlayerIndexData } from "./use-player-index-data";
import { apiLeaderboardValue, numberFormat, type ApiSort, teamName } from "./api-player-metrics";

const apiLeaderboardMetrics: { id: ApiSort; label: string }[] = [
  { id: "average", label: "Average" },
  { id: "handicap", label: "Handicap" },
  { id: "games", label: "Games" },
  { id: "pinfall", label: "Total pinfall" },
  { id: "seriesCount", label: "Recorded series" },
  { id: "averageSeries", label: "Recorded series average" },
  { id: "highGame", label: "High game" },
  { id: "highSeries", label: "High series" },
  { id: "highHandicapGame", label: "High handicap game" },
  { id: "highHandicapSeries", label: "High handicap series" },
  { id: "latestAverage", label: "Latest series average" },
  { id: "latestSeries", label: "Latest series" },
  { id: "known200Games", label: "Known 200+ games" },
  { id: "known600Series", label: "Known 600+ series" },
  { id: "known700Series", label: "Known 700+ series" },
];

export const ApiPlayerLeaderboard: FC = () => {
  const { data, isLoading, error } = usePlayerIndexData("api");
  const [params, setParams] = useSearchParams();
  const regular = params.get("roster") === "regular";
  const [stat, setStat] = useState<ApiSort>(
    () => apiLeaderboardMetrics.find((m) => m.id === params.get("metric"))?.id ?? "average",
  );
  const [minimum, updateMinimum] = useEligibility();
  const minGames = regular ? 1 : minimum;
  function setMinGames(n: number) {
    updateMinimum(n);
    if (regular) setParams({ source: "api" }, { replace: true });
  }
  const [selectedTeams, setSelectedTeams] = useState<string[]>([]);
  const teams = useMemo(
    () => [...new Set((data ?? []).map(teamName))].sort((a, b) => a.localeCompare(b)),
    [data],
  );
  const entries = useMemo(
    () =>
      (data ?? [])
        .filter(
          (player) =>
            (!regular || apiStats(player)?.sheet?.teamNumber != null) &&
            player.games >= minGames &&
            (selectedTeams.length === 0 || selectedTeams.includes(teamName(player))),
        )
        .flatMap((player) => {
          const value = apiLeaderboardValue(player, stat);
          return value != null && Number.isFinite(value)
            ? [{ id: player.id, name: player.name, games: player.games, team: teamName(player), value }]
            : [];
        })
        .sort(descendingScore),
    [data, regular, minGames, selectedTeams, stat],
  );

  if (isLoading) return <Loader />;
  if (error != null) return <ErrorDisplay message="Error loading A.B.C. leaderboard." error={error} />;

  const filters = (
    <div className="bls-podium-filter-grid">
      <Form.Group controlId="api-leaderboard-stat">
        <Form.Label>Stat</Form.Label>
        <Form.Select
          value={stat}
          onChange={(event) => {
            setStat(event.target.value as ApiSort);
          }}
        >
          {apiLeaderboardMetrics.map((metric) => (
            <option key={metric.id} value={metric.id}>
              {metric.label}
            </option>
          ))}
        </Form.Select>
      </Form.Group>
      <Form.Group controlId="api-leaderboard-games">
        <Form.Label>Minimum games</Form.Label>
        <Form.Select
          value={minGames}
          onChange={(event) => {
            setMinGames(Number(event.target.value));
          }}
        >
          {thresholds.map((n) => (
            <option key={n} value={n}>
              {n}+
            </option>
          ))}
        </Form.Select>
      </Form.Group>
      <div role="group" aria-label="Teams">
        <span className="bls-podium-filter-label">Teams</span>
        <TeamFilter
          teams={teams}
          selected={selectedTeams}
          onChange={setSelectedTeams}
          idPrefix="api-leaderboard-team"
          fullWidth
        />
      </div>
    </div>
  );

  const metric = apiLeaderboardMetrics.find((metric) => metric.id === stat)?.label ?? "Average";
  return (
    <LeaderboardPodium
      entries={entries}
      minimum={minGames}
      metric={metric}
      scope={
        "A.B.C. Data · Current sheet" +
        (regular ? " · Regular roster only · Change minimum to include substitutes" : "") +
        (stat.startsWith("known") || stat === "seriesCount" || stat === "averageSeries"
          ? " · Complete weekly game coverage required"
          : "")
      }
      filters={filters}
      formatValue={(value) => numberFormat.format(value)}
    />
  );
};
