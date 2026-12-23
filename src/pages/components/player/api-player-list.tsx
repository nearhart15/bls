import { useDirectory, useDirectoryField } from "./directory-state";
import { TeamLogo } from "../team-logo";
import { TeamFilter } from "../filters/team-filter";
import { SortHeader } from "../sort-header";
import { type FC, useMemo } from "react";
import { Link } from "react-router";
import { Badge, Card, CardBody, Form, Table } from "react-bootstrap";
import type { PlayerListEntry } from "../../../data/player/player-aggregate";
import { apiStats } from "../../../data/player/api-player-data";
import ErrorDisplay from "../error-display";
import Loader from "../loader";
import { usePlayerIndexData } from "./use-player-index-data";
import { apiLeaderboardValue, numberFormat, type ApiSort, teamName } from "./api-player-metrics";

type ApiPlayerListSort = "name" | "team" | ApiSort;
type SortDir = "asc" | "desc";

function compare(a: PlayerListEntry, b: PlayerListEntry, key: ApiPlayerListSort, dir: SortDir) {
  const direction = dir === "asc" ? 1 : -1;
  if (key === "name") return direction * a.name.localeCompare(b.name);
  if (key === "team")
    return direction * (teamName(a).localeCompare(teamName(b)) || a.name.localeCompare(b.name));
  const left = apiLeaderboardValue(a, key),
    right = apiLeaderboardValue(b, key);
  if (left == null || right == null)
    return Number(left == null) - Number(right == null) || a.name.localeCompare(b.name);
  return direction * (left - right) || a.name.localeCompare(b.name);
}
export const ApiPlayerList: FC<{ title?: string }> = ({ title = "A.B.C. Player Stats" }) => {
  const { data, isLoading, error } = usePlayerIndexData("api");
  const [query, setQuery] = useDirectory(Boolean(data) && !isLoading);
  const [sort, setSort] = useDirectoryField<ApiPlayerListSort>("apiSort", "average");
  const [sortDir, setSortDir] = useDirectoryField<SortDir>("apiDir", "desc");
  const [selectedTeams, setSelectedTeams] = useDirectoryField<string[]>("teams", []);
  const [expanded, expand] = useDirectoryField("expanded", "");
  const teams = useMemo(
    () => Array.from(new Set((data ?? []).map(teamName))).sort((a, b) => a.localeCompare(b)),
    [data],
  );
  const onSort = (k: ApiPlayerListSort) => {
    if (k === sort) setSortDir((c) => (c === "asc" ? "desc" : "asc"));
    else {
      setSort(k);
      setSortDir(k === "name" || k === "team" ? "asc" : "desc");
    }
  };
  const players = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    const rows = (data ?? [])
      .filter((p) => selectedTeams.length === 0 || selectedTeams.includes(teamName(p)))
      .filter((p) => !q || `${p.name} ${teamName(p)}`.toLocaleLowerCase().includes(q))
      .sort((a, b) => compare(a, b, sort, sortDir));
    return rows;
  }, [data, query, sort, sortDir, selectedTeams]);
  if (isLoading) return <Loader />;
  if (error != null) return <ErrorDisplay message="Error loading API player stats." error={error} />;
  return (
    <div>
      <Card className="bls-profile-card bls-dropdown-card">
        <CardBody className="directory-search d-flex flex-wrap gap-2 align-items-center justify-content-between">
          <div>
            <strong>{title}</strong>{" "}
            <Badge bg="secondary" pill>
              {players.length} {players.length === 1 ? "bowler" : "bowlers"}
            </Badge>
          </div>
          <div className="d-flex flex-wrap gap-2">
            {(query || selectedTeams.length > 0) && (
              <button
                className="btn btn-sm btn-outline-secondary"
                onClick={() => {
                  setQuery("");
                  setSelectedTeams([]);
                }}
              >
                Clear filters
              </button>
            )}
            <Form.Control
              aria-label="Search bowler or team"
              size="sm"
              type="search"
              placeholder="Search bowler or team"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
              }}
              style={{ maxWidth: 240 }}
            />
            <TeamFilter
              teams={teams}
              selected={selectedTeams}
              onChange={setSelectedTeams}
              idPrefix="api-team"
              size="sm"
            />
          </div>
        </CardBody>
        <div className="bls-api-mobile-sort">
          <Form.Select
            aria-label="Sort A.B.C. players by"
            value={sort}
            onChange={(e) => {
              const key = e.target.value as ApiPlayerListSort;
              setSort(key);
              setSortDir(key === "name" || key === "team" ? "asc" : "desc");
            }}
          >
            {[
              ["name", "Bowler"],
              ["team", "Team"],
              ["average", "Average"],
              ["handicap", "Handicap"],
              ["games", "Games"],
              ["pinfall", "Pins"],
              ["highGame", "High game"],
              ["highSeries", "High series"],
              ["latestSeries", "Latest series"],
            ].map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Form.Select>
          <Form.Select
            aria-label="A.B.C. player sort order"
            value={sortDir}
            onChange={(e) => {
              setSortDir(e.target.value as SortDir);
            }}
          >
            <option value="desc">Descending</option>
            <option value="asc">Ascending</option>
          </Form.Select>
        </div>
        <div className="table-responsive">
          <Table size="sm" className="bls-api-player-table mb-0 align-middle">
            <thead>
              <tr>
                <th>#</th>
                <SortHeader label="Bowler" sortKey="name" active={sort} dir={sortDir} onSort={onSort} />
                <SortHeader label="Team" sortKey="team" active={sort} dir={sortDir} onSort={onSort} />
                <SortHeader
                  label="Avg"
                  sortKey="average"
                  active={sort}
                  dir={sortDir}
                  onSort={onSort}
                  className="text-end"
                />
                <SortHeader
                  label="Hdcp"
                  sortKey="handicap"
                  active={sort}
                  dir={sortDir}
                  onSort={onSort}
                  className="text-end"
                />
                <SortHeader
                  label="Games"
                  sortKey="games"
                  active={sort}
                  dir={sortDir}
                  onSort={onSort}
                  className="text-end"
                />
                <SortHeader
                  label="Pins"
                  sortKey="pinfall"
                  active={sort}
                  dir={sortDir}
                  onSort={onSort}
                  className="text-end"
                />
                <SortHeader
                  label="HG"
                  sortKey="highGame"
                  active={sort}
                  dir={sortDir}
                  onSort={onSort}
                  className="text-end"
                />
                <SortHeader
                  label="HS"
                  sortKey="highSeries"
                  active={sort}
                  dir={sortDir}
                  onSort={onSort}
                  className="text-end"
                />
                <SortHeader
                  label="Latest"
                  sortKey="latestSeries"
                  active={sort}
                  dir={sortDir}
                  onSort={onSort}
                  className="text-end"
                />
              </tr>
            </thead>
            <tbody>
              {players.length === 0 && (
                <tr>
                  <td colSpan={10} className="text-center py-4">
                    No bowlers match the filters.
                  </td>
                </tr>
              )}
              {players.map((p, i) => (
                <tr key={p.id} data-expanded={expanded === p.id}>
                  <td>{i + 1}</td>
                  <td>
                    <Link className="bls-link fw-semibold" to={`/player/${p.id}`}>
                      {p.name}
                    </Link>
                    <button
                      type="button"
                      className="btn btn-sm d-sm-none float-end"
                      aria-label={"Details for " + p.name}
                      aria-expanded={expanded === p.id}
                      onClick={() => {
                        expand(expanded === p.id ? "" : p.id);
                      }}
                    >
                      {expanded === p.id ? "Less" : "More"}
                    </button>
                  </td>
                  <td><TeamLogo name={teamName(p)}/>{teamName(p)}</td>
                  <td className="text-end fw-semibold">
                    {p.average != null ? numberFormat.format(p.average) : "—"}
                  </td>
                  <td className="text-end">{apiStats(p)?.handicap ?? "—"}</td>
                  <td className="text-end">{p.games || "—"}</td>
                  <td className="text-end">{p.pinfall.toLocaleString()}</td>
                  <td className="text-end">{p.highGame || "—"}</td>
                  <td className="text-end">{p.highSeries || "—"}</td>
                  <td className="text-end">{apiStats(p)?.latestSeries ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      </Card>
    </div>
  );
};
