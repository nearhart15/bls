import { useMemo } from "react";
import {
  API_PLAYER_HISTORY_INDEX_CACHE_CATEGORY,
  apiPlayerHistoryIndexFetcher,
  findHistoricalPlayer,
} from "../../data/player/api-player-history";
import { useCachedFetcher } from "../components/cache/data-loader";
import { usePlayerIndexData } from "../components/player/use-player-index-data";
import { playerTeams } from "../components/player-teams";
import { readStorage, writeStorage } from "../components/safe-storage";

function key(archive: boolean, id: string) {
  return "lab-" + (archive ? "archive-" : "frame-") + id;
}
export function rememberPair(archive: boolean, id: string, other: string) {
  writeStorage(key(archive, id), other);
  writeStorage(key(!archive, other), id);
}
export function useStudioIdentity(archive: boolean, requested: string) {
  const frame = usePlayerIndexData("frame"),
    api = usePlayerIndexData("api");
  const index = useCachedFetcher(
    apiPlayerHistoryIndexFetcher,
    API_PLAYER_HISTORY_INDEX_CACHE_CATEGORY,
  );
  return useMemo(() => {
    const entries = api.data ?? [];
    const archiveKey = (player: (typeof entries)[number]) => {
      const match =
        index.data &&
        findHistoricalPlayer(
          index.data,
          player.name,
          player.appearanceSlices[0]?.teamName,
        );
      return match?.playerKey || match?.normalizedName;
    };
    const active = archive
      ? entries.find((p) => p.id === requested)
      : undefined;
    const id = active ? (archiveKey(active) ?? "choose") : requested;
    const saved = readStorage(key(archive, id));
    const matches = new Set<string>();
    for (const team of playerTeams(frame.data, api.data)) {
      for (const { pair } of team.players) {
        if (!pair.frame || !pair.api) continue;
        const player = entries.find((p) => p.id === pair.api?.playerId);
        const history = player && archiveKey(player);
        if (!history) continue;
        if (archive && history === id) matches.add(pair.frame.playerId);
        if (!archive && pair.frame.playerId === id) matches.add(history);
      }
    }
    const other =
      saved && readStorage(key(!archive, saved)) === id
        ? saved
        : matches.size === 1
          ? [...matches][0]
          : "choose";
    return { id, other, name: active?.name };
  }, [api.data, frame.data, index.data, archive, requested]);
}
