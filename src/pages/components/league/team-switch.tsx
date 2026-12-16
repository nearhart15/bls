import { Link, useSearchParams } from "react-router";
import { apiComparisonIssue } from "../../../data/league/league-comparison";
import type { LeagueDetails } from "../../../data/league/league-details";
import type {
  BeerLeagueData,
  BeerStanding,
} from "../../../data/league/beer-sheet";

export function useTeamTab() {
  const [params, setParams] = useSearchParams();
  const value = params.get("tab");
  const tab = value === "record" || value === "roster" ? value : "scoring";
  return [
    tab,
    (next: string) => {
      const p = new URLSearchParams(params);
      p.set("tab", next);
      setParams(p, { replace: true, preventScrollReset: true });
    },
  ] as const;
}

export function TeamSwitch({
  api = false,
  league,
  sheet,
  a,
  b,
  tab,
}: {
  api?: boolean;
  league?: LeagueDetails;
  sheet?: BeerLeagueData;
  a?: BeerStanding;
  b?: BeerStanding;
  tab: string;
}) {
  const matched =
    league && sheet && a && b && !apiComparisonIssue(sheet, league, a, b);
  const first =
    matched && league.teams.find((t) => t.number === a.number && t.teamStats);
  const second =
    matched && league.teams.find((t) => t.number === b.number && t.teamStats);
  const linked = first && second && league.id && first.id && second.id;
  const next = new URLSearchParams({ source: api ? "frame" : "api", tab });
  if (linked && first && second && league.id && first.id && second.id) {
    next.set("league", league.id);
    next.set("a", api ? first.id : String(first.number));
    next.set("b", api ? second.id : String(second.number));
  }
  return (
    <div className="mb-3">
      <Link
        className="btn btn-outline-primary"
        to={"/team/compare?" + next.toString()}
      >
        {linked ? "Switch to " : "Choose teams in "}
        {api ? "BinBin Data" : "A.B.C. Data"}
      </Link>
      {!linked && (
        <p className="small">
          This pair has no confirmed match in the other source. Switching starts
          a new comparison.
        </p>
      )}
      {api &&
        first &&
        second &&
        a &&
        b &&
        league.id &&
        [first, second].map((team, i) => {
          const row = i === 0 ? a : b;
          return (
            <p key={team.id} className="mb-1">
              {row.name} · Official sheet {row.won}–{row.lost} · Calculated from
              BinBin {team.pointsWonLost.join("–")}{" "}
              <Link to={"/league/" + league.id + "/" + team.id+"?focus=record"}>
                Record details
              </Link>
            </p>
          );
        })}
    </div>
  );
}
