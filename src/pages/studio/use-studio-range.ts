import { useSearchParams } from "react-router";
import { filterGames, type Game } from "./model";

export function useStudioRange(
  games: Game[],
  id: string,
  against: string,
  tab: string,
  archive: boolean,
  other: string,
) {
  const all = games.filter((g) => g.id === id);
  const seasons = Array.from(new Map(all.map((g) => [g.league, g.season]))).reverse();
  const [params, setParams] = useSearchParams();
  const period = params.get("period");
  const seasonHint = params.get("season");
  const range = ["Career", "Custom", "Last 10 games", "Last 5 weeks"].find((r) => r === period) ?? "Season";
  const season =
    seasons.find(([k]) => k === seasonHint)?.[0] ??
    seasons.find(([, name]) => period && name.endsWith(period))?.[0] ??
    seasons[0]?.[0] ??
    "";
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const reversed = Boolean(range === "Custom" && from && to && from > to);
  function changeRange(next: string, selected = season, first?: string, last?: string) {
    const query = new URLSearchParams(params);
    query.set("period", next);
    query.set("season", selected);
    if (next === "Custom") {
      const dates = all.filter((g) => g.league === selected);
      query.set("from", first ?? dates[0]?.date ?? "");
      query.set("to", last ?? dates[dates.length - 1]?.date ?? "");
    } else {
      query.delete("from");
      query.delete("to");
    }
    setParams(query, { replace: true, preventScrollReset: true });
  }
  const a = filterGames(all, range, season, from, to);
  const otherSeason = against.startsWith("season:"),
    pool = against === "pool";
  const leagues = new Set(a.map((g) => g.league));
  const b = !against
    ? []
    : otherSeason
      ? all.filter((g) => g.league === against.slice(7))
      : pool
        ? games.filter(
            (g) =>
              g.id !== id && g.date >= a[0]?.date && g.date <= a[a.length - 1]?.date && leagues.has(g.league),
          )
        : filterGames(
            games.filter((g) => g.id === against),
            range,
            season,
            from,
            to,
          );
  const rival = pool ? "Other bowlers" : otherSeason ? b[0]?.season : b[0]?.name;
  const data = { a, b, rival };
  const context = [id, range, season, from, to, against].join("/");
  const periodQuery = new URLSearchParams({
    period: range,
    ...(range === "Season" ? { season } : {}),
    ...(range === "Custom" ? { from, to } : {}),
  });
  const cross = new URLSearchParams(periodQuery);
  if (range === "Season" && season !== seasons[0]?.[0] && a.length) {
    cross.set("period", "Custom");
    cross.set("from", a[0].date);
    cross.set("to", a[a.length - 1].date);
  }
  if (other === "choose" && all.length) {
    cross.set("match", id);
    cross.set("name", all[0].name);
  }
  const otherUrl =
    "/studio/" + (archive ? "binbin/" : "archive/") + encodeURIComponent(other) + "?" + cross.toString();
  const competitors =
    !a.length || tab !== "Season race"
      ? []
      : games.filter(
          (g) =>
            leagues.has(g.league) &&
            (range === "Career" ||
              range === "Season" ||
              (range === "Custom"
                ? (!from || g.date >= from) && (!to || g.date <= to)
                : g.date >= a[0].date && g.date <= a[a.length - 1].date)) &&
            (g.id !== id || a.includes(g)),
        );
  return {
    params,
    all,
    seasons,
    range,
    season,
    from,
    to,
    reversed,
    changeRange,
    a,
    b,
    pool,
    rival,
    data,
    context,
    periodQuery,
    otherUrl,
    competitors,
  };
}
