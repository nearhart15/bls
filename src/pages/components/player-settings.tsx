import {useLocation} from "react-router";
import {getProfile, getStatus, loadFailed, subscribe} from "../../account-store";
import { useMemo, useState, useSyncExternalStore } from "react";
import { ChevronDown } from "react-bootstrap-icons";
import { usePlayerIndexData } from "./player/use-player-index-data";
import { saveMyPlayer, useMyPlayer, type PlayerPair } from "./my-player";
import { playerTeams } from "../../data/player/player-teams";

export default function PlayerSettings() {
  const status = useSyncExternalStore(subscribe, getStatus);
  const location=useLocation();
  const [query, setQuery] = useState("");
  const frame = usePlayerIndexData("frame");
  const api = usePlayerIndexData("api");
  const savedFrame = useMyPlayer("frame");
  const savedApi = useMyPlayer("api");
  const [draft, setDraft] = useState<string>();
  const [failed, setFailed] = useState(false);
  const teams = useMemo(
    () => playerTeams(frame.data, api.data),
    [frame.data, api.data],
  );
  const saved = savedFrame ?? savedApi;
  const results = teams.flatMap((t) =>
    t.players
      .filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()))
      .map((p) => ({ t, p })),
  );
  const samePlayer = ({ pair }: { pair: PlayerPair }) => {
    const record = savedFrame ? pair.frame : pair.api;
    return (
      saved &&
      record &&
      record.playerId === saved.playerId &&
      record.teamId === saved.teamId
    );
  };
  const selected = teams.find((team) => team.players.some(samePlayer));
  const team =
    draft === undefined ? selected : teams.find((item) => item.id === draft);
  const current =
    draft === undefined ? selected?.players.find(samePlayer) : undefined;
  function save(pair: PlayerPair) {
    const ok = saveMyPlayer(pair);
    setFailed(!ok);
    if (ok) {
      setDraft(undefined);
      setQuery("");
    }
  }

  return (
    <details key={location.key} open={new URLSearchParams(location.search).get("open")==="player"} className="bls-appearance">
      <summary className="dropdown-item flex-wrap">
        My player
        <ChevronDown className="ms-auto" size={14} aria-hidden="true" />
        <small className="w-100 text-body-secondary">
          {saved
            ? (selected?.players.find(samePlayer)?.name ?? "Saved bowler")
            : "Using default bowler"}
        </small>
      </summary>
      <div className="px-2 pb-2 d-grid gap-2">
        <small>{loadFailed() ? "Account unavailable. Changes apply to guest settings only." : getProfile()==="Guest" ? "Guest choices are saved in this browser." : status || "Your selection syncs to your account."}</small>
        {(frame.error != null || api.error != null) && (
          <small role="status">
            One roster is unavailable. Try again later to match both.
          </small>
        )}
        {frame.isLoading || api.isLoading ? (
          <small role="status">Loading teams…</small>
        ) : !teams.length ? (
          <small role="status">No rosters available.</small>
        ) : (
          <>
            <input
              type="search"
              aria-label="Search all teams by bowler"
              placeholder="Find by name"
              className="form-control"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
              }}
            />
            {query.trim() && (
              <div style={{ maxHeight: 200, overflow: "auto" }}>
                {!results.length && (
                  <small role="status">No matching players</small>
                )}
                {results.map(({ t, p }) => (
                  <button
                    type="button"
                    className="btn text-start w-100"
                    key={t.id + p.id}
                    disabled={p.pair.api?.playerId.startsWith(
                      "api-unresolved-",
                    )}
                    onClick={() => {
                      save(p.pair);
                    }}
                  >
                    Set as my player · {p.name} · {t.name}
                  </button>
                ))}
              </div>
            )}
            <details><summary>Browse teams</summary><label className="p-0" htmlFor="my-team">
              Team
            </label>
            <select
              className="form-select"
              id="my-team"
              value={team?.id ?? ""}
              onChange={(event) => {
                setDraft(event.target.value);
              }}
            >
              <option value="">Choose a team</option>
              {teams.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            <label className="p-0" htmlFor="my-player">
              Player
            </label>
            <select
              className="form-select"
              id="my-player"
              disabled={!team}
              value={current?.id ?? ""}
              onChange={(event) => {
                const player = team?.players.find(
                  (item) => item.id === event.target.value,
                );
                if (player) save(player.pair);
              }}
            >
              <option value="" disabled>
                Choose a player
              </option>
              {team?.players.map(({ id, name, pair }) => (
                <option
                  key={id}
                  value={id}
                  disabled={Boolean(
                    pair.api?.playerId.startsWith("api-unresolved-"),
                  )}
                >
                  {name}
                  {pair.frame && pair.api
                    ? ""
                    : pair.frame
                      ? " · BinBin only"
                      : " · A.B.C. only"}
                </option>
              ))}
            </select></details>
            {current?.pair.frame &&
              current.pair.api &&
              (current.pair.api.playerId !== savedApi?.playerId ||
                current.pair.frame.playerId !== savedFrame?.playerId) && (
                <button
                  className="btn btn-outline-primary"
                  onClick={() => {
                    save(current.pair);
                  }}
                >
                  Use this player for both
                </button>
              )}
            {saved && !selected && draft === undefined && (
              <small role="status">
                Choose a player from the updated roster.
              </small>
            )}
          </>
        )}
        {saved && (
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={() => {
              save({});
            }}
          >
            Clear default
          </button>
        )}
        {failed && (
          <small role="alert">Couldn’t save this change on your device.</small>
        )}
      </div>
    </details>
  );
}
