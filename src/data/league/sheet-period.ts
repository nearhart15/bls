import { normalizeResultsDate } from "../utils/results-date.ts";

// Weekly revisions belong to a dated outing. Fall and winter share a
// LeagueSecretary season but can restart the center's week numbering.
export interface Snapshot {
  season: string;
  week: number;
  revision: number;
  json: string;
  date?: string;
}

export function latestSnapshots<T extends Snapshot>(entries: T[]): T[] {
  const latest = new Map<string, T>();
  for (const entry of entries) {
    if (
      !/^[a-z0-9-]+\/week-\d+(?:-r\d+)?\.json$/.test(entry.json) ||
      !Number.isInteger(entry.week) ||
      entry.week < 1 ||
      !Number.isInteger(entry.revision)
    )
      continue;
    const key = [entry.season, normalizeResultsDate(entry.date) ?? entry.date ?? "", entry.week].join(":");
    if ((latest.get(key)?.revision ?? -1) < entry.revision) latest.set(key, entry);
  }
  return [...latest.values()];
}

interface League {
  name?: string;
  season?: string | null;
  date?: string | null;
}

export function sheetPeriod(league?: League) {
  const date = normalizeResultsDate(league?.date);
  if (!date) return null;
  const [year, month] = date.split("-").map(Number);
  const term = /\b(fall|winter|summer)\b/i.exec([league?.name, league?.season].join(" "))?.[1]?.toLowerCase();
  const summer = term ? term === "summer" : month >= 5 && month <= 8;
  const start = !summer && month < 7 ? year - 1 : year;
  const seasonCode = summer ? "u" : "f";
  return {
    date,
    key: start + "-" + seasonCode,
    year: start,
    seasonCode,
    label: (summer ? "Summer " : "Fall ") + start,
  };
}
