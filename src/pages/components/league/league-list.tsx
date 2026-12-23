import {TeamLogo} from "../team-logo";
/* Modern league list © 2026 */
import {useMyPlayer} from "../my-player";
import {type FC, useCallback} from "react";
import {Link} from "react-router";
import {Badge, Card, CardBody, CardFooter, CardHeader, ListGroup, ListGroupItem} from "react-bootstrap";
import {PlayCircleFill} from "react-bootstrap-icons";
import {AvailableLeagues, LeagueInfo} from "../../../data/league/league-info";
import {LEAGUE_LIST_CACHE_CATEGORY, leagueInfoListFetcher} from "../../../data/league/league-api";
import Loader from "../loader";
import ErrorDisplay from "../error-display";
import {useCachedFetcher} from "../cache/data-loader";

const League: FC<{league: LeagueInfo;season:string}> = ({league,season}) => {
        return <ListGroupItem className="d-flex flex-wrap align-items-center gap-2 py-2">
            <span className="text-body-secondary me-1">{league.name}</span>
            <span className="d-flex flex-wrap align-items-center gap-2">
                {league.teams.map((team, index) => <span key={team.id} className="d-inline-flex align-items-center gap-2">
                    {index > 0 && <span className="text-body-secondary" aria-hidden="true">·</span>}
                    {league.hasData() ? <Link className="bls-link fw-semibold" aria-label={[team.name,league.name,season].join(" · ")} to={`/league/${String(league.id)}/${String(team.id)}`}><TeamLogo name={team.name}/>{team.name}</Link> : <span className="text-body-secondary"><TeamLogo name={team.name}/>{team.name}</span>}
                </span>)}
            </span>
            {!league.hasData() && <Badge bg="secondary">No published scores</Badge>}
            {league.ongoing && league.hasData() && <Badge bg="success" className="d-inline-flex align-items-center gap-1 ms-auto"><PlayCircleFill size={12}/> Live</Badge>}
        </ListGroupItem>;

};

const LeagueList: FC = () => {
    const preferred = useMyPlayer("frame");
    const fetcher=useCallback(()=>leagueInfoListFetcher(),[]);
    const {data,isLoading,error}=useCachedFetcher<AvailableLeagues>(fetcher,LEAGUE_LIST_CACHE_CATEGORY);
    return <Card className="mb-0 h-100"><CardHeader className="bls-league-list-header d-flex align-items-center justify-content-between"><span>Leagues & Teams</span>
        {preferred && data?.findLeague(preferred.leagueId)?.teams.some(team => team.id === preferred.teamId) &&
            <Link className="bls-link fw-semibold" to={"/league/" + encodeURIComponent(preferred.leagueId) + "/" + encodeURIComponent(preferred.teamId)}>My team</Link>}</CardHeader>{isLoading&&<div className="card-body"><Loader/></div>}{error!=null&&<ErrorDisplay message="Error loading leagues. Nothing else on the site will probably work." error={error}/>} {data?.seasons.map(season=><CardBody className="py-2 px-3" key={season.season}><details open={season.leagues.some(item=>item.ongoing)}><summary className="bls-section-title mb-1">{season.leagues.some(item=>item.ongoing) ? "Active" : "Archive"} · {season.season} Season</summary><ListGroup variant="flush" className="bls-league-list-compact">{season.leagues.map(league=><League season={String(season.season)} league={league} key={league.id}/>)}</ListGroup></details></CardBody>)}<CardFooter className="text-center">USBC seasons run September → August</CardFooter></Card>;
};
export default LeagueList;
