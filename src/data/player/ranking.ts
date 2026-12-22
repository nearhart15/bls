/** Competition ranking for an already sorted list. Equal values share a place. */
export function competitionRanks<T>(rows: readonly T[], value: (row: T) => number) {
  let rank = 0,
    previous: number | undefined;
  return rows.map((row, index) => {
    const score = value(row);
    if (score !== previous) rank = index + 1;
    previous = score;
    return rank;
  });
}

export function descendingScore(a: { value: number; name: string }, b: { value: number; name: string }) {
  return b.value - a.value || a.name.localeCompare(b.name);
}

export function regularLeaders<T extends { name: string; games: number; isSub: boolean }>(
  rows: T[],
  metric: (row: T) => number,
) {
  return rows
    .filter((p) => p.games > 0 && !p.isSub)
    .sort((a, b) => descendingScore({ value: metric(a), name: a.name }, { value: metric(b), name: b.name }))
    .slice(0, 10);
}
