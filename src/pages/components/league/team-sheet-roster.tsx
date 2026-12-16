import {type ReactNode, useId} from "react";
import {Link} from "react-router";
import {apiPlayerId, type BeerPlayer} from "../../../data/league/beer-sheet";
import "../../../sass/team-sheet-roster.scss";

interface TeamSheetRosterProps {
    number: number;
    players: BeerPlayer[];
    heading: string;
    renderPlayerName?: (teamNumber: number, player: BeerPlayer) => ReactNode;
}

export default function TeamSheetRoster({number, players, heading, renderPlayerName}: TeamSheetRosterProps) {
    const id = useId();
    return <section className="bb-sheet-roster" aria-labelledby={id}>
        <header>
            <h2 id={id}>{heading}</h2>
            <Link to="/player/compare?source=api">Compare players <span aria-hidden="true">→</span></Link>
        </header>
        <table aria-labelledby={id}>
            <thead><tr>
                <th scope="col">Bowler</th><th scope="col" className="bb-roster-extra">Games</th>
                <th scope="col" aria-label="Average">Avg</th><th scope="col" className="bb-roster-extra">Handicap</th>
                <th scope="col" aria-label="High game"><span className="bb-roster-long">High game</span><span className="bb-roster-short">HG</span></th>
                <th scope="col" aria-label="High series"><span className="bb-roster-long">High series</span><span className="bb-roster-short">HS</span></th>
            </tr></thead>
            <tbody>{players.map((player, index) => {
                const initials = player.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("");
                const playerId = apiPlayerId(number, player.name, index, players);
                return <tr key={playerId}>
                    <th scope="row"><div>
                        <span aria-hidden="true">{initials}</span>
                        {renderPlayerName ? renderPlayerName(number, player) : <Link to={"/player/" + playerId}>{player.name}</Link>}
                    </div></th>
                    <td className="bb-roster-extra">{player.games}</td>
                    <td><strong>{player.games > 0 ? player.average : "—"}</strong></td>
                    <td className="bb-roster-extra">{player.handicap}</td>
                    <td>{player.games > 0 ? player.highGame : "—"}</td>
                    <td>{player.games > 0 ? player.highSeries : "—"}</td>
                </tr>;
            })}</tbody>
        </table>
    </section>;
}
