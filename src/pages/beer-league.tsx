import {useMyPlayer} from "./components/my-player";
import LeagueStandings from "./components/league/league-standings";
import "../sass/league-standings.scss";
import {useDesign} from "./components/theme";
import {SandbaggerLeaderboard} from "./components/league/sandbagger-leaderboard";
import {RankingTable} from "./components/player/ranking-table";
import {beerSheetFetcher as beerLeagueFetcher, apiPlayerId, normalizePlayerName as normalizeName, type BeerLeagueData, type BeerPlayer} from "../data/league/beer-sheet";
import {SortHeader} from "./components/sort-header";
import {memo,type FC,useCallback,useMemo,useState} from "react";
import {Link,useSearchParams} from "react-router";
import {Accordion,Alert,Card,Col,Form,Nav,Row,Spinner,Tab,Table} from "react-bootstrap";
import {Search} from "react-bootstrap-icons";
import {buildFullPlayerList,PLAYER_INDEX_CACHE_CATEGORY,type PlayerListEntry} from "../data/player/player-aggregate";
import {useCachedFetcher} from "./components/cache/data-loader";
import {safeArapahoeLink} from "../data/utils/safe-link";

type PlayerSortKey="name"|"teamName"|"average"|"handicap"|"games"|"pins"|"highGame"|"highSeries";
interface LeaguePlayerRow extends BeerPlayer{teamNumber:number|null;teamName:string;division:string|null;isSub:boolean;apiPlayerId:string;framePlayer?:PlayerListEntry}


const renderPlayerName = (p: LeaguePlayerRow) =>
    <Link to={`/player/${p.framePlayer?.id ?? p.apiPlayerId}`} className="fw-semibold text-decoration-none">{p.name}</Link>;

// Resort by moving the existing rows. Re-render cells only when their data changes.
const PlayerRow = memo(function PlayerRow({player}: {player: LeaguePlayerRow}) {
    return <tr>
        <td>{renderPlayerName(player)}</td><td>{player.teamName}</td>
        <td className="text-end">{player.average || "—"}</td>
        <td className="text-end">{player.handicap || "—"}</td>
        <td className="text-end">{player.games}</td>
        <td className="text-end">{player.pins.toLocaleString()}</td>
        <td className="text-end">{player.highGame || "—"}</td>
        <td className="text-end">{player.highSeries || "—"}</td>
    </tr>;
});

const rosterColumns = ["Avg", "HDCP", "Games", "Pins", "High", "Series"];
const BEER_LEAGUE_CACHE_CATEGORY = "beer-league-import-v1";
function errorMessage(error:unknown){return error instanceof Error?error.message:typeof error==="string"?error:"Unknown error";}

const BeerLeague:FC=()=>{
 const design = useDesign();
 const preferred = useMyPlayer("api");
 const [params,setParams]=useSearchParams();
 const change=(values:Record<string,string>)=>{
    const next=new URLSearchParams(params);
    for(const [key,value] of Object.entries(values)) if(value)next.set(key,value);else next.delete(key);
    setParams(next,{replace:true,preventScrollReset:true});
 };
 const requested=params.get("tab")??"";
 const activeTab=["teams","players","leaders"].includes(requested)?requested:"overview";
 const category=params.get("category")??"Average Leaders";
 const playerSearch=params.get("search")??"";
 const setPlayerSearch=(search:string)=>{change({search});};
 const compact=params.get("columns")!=="full"&&(params.get("columns")==="compact"||Boolean(window.matchMedia?.("(max-width:767px)").matches));
 const setCompact=(value:boolean)=>{change({columns:value?"compact":"full"});};
 const density=<button className="btn btn-sm btn-outline-primary mb-2" onClick={()=>{setCompact(!compact);}}>{compact?"Show all columns":"Compact summary"}</button>;
 const[playerSort,setPlayerSort]=useState<{key:PlayerSortKey;direction:"asc"|"desc"}>({key:"games",direction:"desc"});
 const dataFetcher=useCallback(()=>beerLeagueFetcher(),[]);
 const{data,isLoading,error}=useCachedFetcher<BeerLeagueData>(dataFetcher,BEER_LEAGUE_CACHE_CATEGORY);
 const frameFetcher=useCallback(()=>buildFullPlayerList(),[]);const{data:framePlayers}=useCachedFetcher<PlayerListEntry[]>(frameFetcher,PLAYER_INDEX_CACHE_CATEGORY);
 const frameByName=useMemo(()=>new Map((framePlayers??[]).map(p=>[normalizeName(p.name),p])),[framePlayers]);
 const allPlayers=useMemo<LeaguePlayerRow[]>(()=>{if(!data)return[];const roster=data.teams.flatMap(team=>team.players.map((player,index)=>({...player,teamNumber:team.number,teamName:team.name,division:team.division??null,isSub:false,apiPlayerId:apiPlayerId(team.number,player.name,index,team.players),framePlayer:frameByName.get(normalizeName(player.name))})));const subs=(data.substitutes??[]).map((player,index)=>({...player,teamNumber:null,teamName:"Substitute",division:null,isSub:true,apiPlayerId:apiPlayerId(null,player.name,index,data.substitutes),framePlayer:frameByName.get(normalizeName(player.name))}));return[...roster,...subs];},[data,frameByName]);
 const playerByTeamAndName=useMemo(()=>new Map(allPlayers.map(player=>[`${player.teamNumber??"sub"}:${normalizeName(player.name)}`,player])),[allPlayers]);
 const activePlayers=useMemo(()=>allPlayers.filter(p=>p.games>0),[allPlayers]);
 const visiblePlayers=useMemo(()=>{const q=normalizeName(playerSearch);return allPlayers.filter(p=>!q||normalizeName(`${p.name} ${p.teamName}`).includes(q)).sort((a,b)=>{const av=a[playerSort.key],bv=b[playerSort.key];const comparison=typeof av==="string"&&typeof bv==="string"?av.localeCompare(bv,undefined,{numeric:true,sensitivity:"base"}):Number(av)-Number(bv);return comparison*(playerSort.direction==="asc"?1:-1)||b.average-a.average||a.name.localeCompare(b.name);});},[allPlayers,playerSearch,playerSort]);
 const leaders=useMemo(()=>{const e=activePlayers.filter(p=>!p.isSub);return{byAverage:[...e].sort((a,b)=>b.average-a.average||b.games-a.games).slice(0,10),byHighGame:[...e].sort((a,b)=>b.highGame-a.highGame||b.average-a.average).slice(0,10),byHighSeries:[...e].sort((a,b)=>b.highSeries-a.highSeries||b.average-a.average).slice(0,10),byPins:[...e].sort((a,b)=>b.pins-a.pins||b.games-a.games).slice(0,10)};},[activePlayers]);
 if(error)return <Alert variant="danger">Could not load the imported Beer League data: {errorMessage(error)}</Alert>;if(isLoading||!data)return <div className="d-flex align-items-center gap-2"><Spinner size="sm"/><span>Loading Beer League data…</span></div>;
 const playerSortHeader=(key:PlayerSortKey,label:string)=><SortHeader nativeButton key={key} label={label} sortKey={key} active={playerSort.key} dir={playerSort.direction} className={key==="name"||key==="teamName"?undefined:"text-end"} onSort={next=>setPlayerSort(current=>({key:next,direction:current.key===next?(current.direction==="asc"?"desc":"asc"):(next==="name"||next==="teamName"?"asc":"desc")}))}/>;
 const leaderTable=(players:LeaguePlayerRow[],value:(p:LeaguePlayerRow)=>number,label:string)=><RankingTable compact games={p=>p.games} rows={players} rowKey={p=>`${label}-${p.teamNumber}-${p.name}`} renderName={renderPlayerName} teamName={p=>p.teamName} value={p=>value(p).toLocaleString()} valueLabel={label}/>;
 const sourcePdf = safeArapahoeLink(data.source?.pdfUrl ?? undefined);
 return <div className="bls-beer-league">
  {design === undefined ? <header className="bls-beer-league-header d-flex flex-wrap align-items-start justify-content-between gap-3 mb-3">
   <div>
    <p className="bls-beer-league-meta text-uppercase small fw-semibold mb-1">Arapahoe Bowling Center</p>
    <h1 className="mb-1">{data.league?.name ?? "Beer League"}</h1>
    <div className="bls-beer-league-meta">{data.league?.season} · {data.league?.day} {data.league?.time}{data.league?.week != null && <> · Week {data.league.week}{data.league.totalWeeks ? ` of ${data.league.totalWeeks}` : ""}</>}</div>
   </div>
   <div className="bls-beer-league-meta text-md-end small">
    <div>Sheet date: {data.league?.date ?? "Unknown"}</div>
    {data.generatedAt && <div>Imported: {new Date(data.generatedAt).toLocaleString()}</div>}
    {sourcePdf && <a href={sourcePdf} target="_blank" rel="noopener noreferrer">Open source PDF</a>}
   </div>
  </header> : <header className="bb-sheet-heading">
   <div>
    <p>{data.league?.name ?? "Beer League"}{data.league?.week != null && <> <span aria-hidden="true"> / </span> Week {data.league.week}{data.league.totalWeeks ? ` of ${data.league.totalWeeks}` : ""}</>}</p>
    <h1>{activeTab === "overview" ? "Division standings" : activeTab === "teams" ? "Team rosters" : activeTab === "players" ? "League players" : "League leaders"}</h1>
    <div className="bb-sheet-source">
     {sourcePdf ? <a href={sourcePdf} target="_blank" rel="noopener noreferrer">A.B.C. league sheet <span aria-hidden="true">↗</span></a> : "A.B.C. league sheet"}
     {data.league?.date && <span>{data.league.date}</span>}
     <details><summary>League info</summary>
      <div>Arapahoe Bowling Center · {data.league?.season} · {data.league?.day} {data.league?.time}</div>
      {data.generatedAt && <div>Imported {new Date(data.generatedAt).toLocaleString()}</div>}
     </details>
    </div>
   </div>
   <span className="bb-sheet-art" aria-hidden="true"/>
  </header>}
  <Tab.Container id="beer-league-tabs" activeKey={activeTab} onSelect={key => { if (key !== null) change({tab:key}); }} mountOnEnter unmountOnExit>
   <div className="bls-beer-league-toolbar">
    <Nav variant="tabs" role="tablist" aria-label="League sections">
     <Nav.Link as="button" type="button" eventKey="overview">Overview</Nav.Link>
     <Nav.Link as="button" type="button" eventKey="teams">Teams</Nav.Link>
     <Nav.Link as="button" type="button" eventKey="players">Players</Nav.Link>
     <Nav.Link as="button" type="button" eventKey="leaders">Leaders</Nav.Link>
    </Nav>
    {activeTab === "players" && <div className="bls-league-player-search">
     <Search aria-hidden="true" />
     <Form.Control type="search" value={playerSearch} onChange={e => setPlayerSearch(e.target.value)}
         placeholder="Search bowler or team" aria-label="Search bowler or team" />
     <small className="bb-filter-count">{visiblePlayers.length} results</small>
    </div>}
   </div>
   <Tab.Content>
   <Tab.Pane eventKey="overview" unmountOnExit={false}>
    {density}<div className={compact?"compact-standings":""}><LeagueStandings selectedTeam={Number(params.get("team"))} selectedDivision={params.get("division")} onTeam={(number,division)=>{change({team:String(number),roster:String(number),division:division??""});}} standings={data.standings} teams={data.teams} sheetDate={data.league?.date}
        renderPlayerName={(teamNumber, player) => {
            const row = playerByTeamAndName.get(String(teamNumber) + ":" + normalizeName(player.name));
            return row ? renderPlayerName(row) : player.name;
        }}/></div>
   </Tab.Pane>
   <Tab.Pane eventKey="teams">
    <Accordion activeKey={String(data.teams.findIndex(team=>params.has("roster")?String(team.number)===params.get("roster"):preferred?.teamId==="beer-team-"+team.number))} onSelect={key=>{change({roster:key==null?"closed":String(data.teams[Number(key)].number)});}}>{data.teams.map((team,index) => <Accordion.Item eventKey={String(index)} key={team.number}>
     <Accordion.Header>
      <span className="fw-semibold me-2">#{team.number} {team.name}</span>
      {team.place != null && <span className="text-body-secondary small">
       <span className="d-none d-md-inline">· </span>{team.division && team.division + " · "}#{team.place} · {team.won}-{team.lost}
      </span>}
     </Accordion.Header>
     <Accordion.Body className="p-0">
      <div className="table-responsive">
       <Table className="bls-team-roster mb-0 align-middle" aria-label={team.name + " roster"}>
        <thead><tr>
         <th scope="col">Bowler</th>
         {rosterColumns.map(label => <th key={label} scope="col" className="text-end">{label}</th>)}
         <th scope="col" className="text-end d-none d-md-table-cell">Latest</th>
        </tr></thead>
        <tbody>{team.players.map(player => {
         const row = playerByTeamAndName.get(team.number + ":" + normalizeName(player.name));
         const values = [player.average || "—", player.handicap || "—", player.games,
          player.pins.toLocaleString(), player.highGame || "—", player.highSeries || "—"];
         return <tr key={team.number + "-" + player.name}>
          <td>{row ? renderPlayerName(row) : player.name}</td>
          {rosterColumns.map((label, i) => <td key={label} className="text-end">
           <span className="d-md-none" aria-hidden="true">{label}</span>{values[i]}
          </td>)}
          <td className="text-end d-none d-md-table-cell">{player.weekScoresRaw.length ? player.weekScoresRaw.join(" / ") : "—"}</td>
         </tr>;
        })}</tbody>
       </Table>
      </div>
     </Accordion.Body>
    </Accordion.Item>)}</Accordion>
   </Tab.Pane>
   <Tab.Pane eventKey="players">{density}{!compact&&<small className="d-md-none"> ↔ Scroll for more stats</small>}<Card className={compact?"sheet-players compact":"sheet-players"}><Card.Body className="p-0"><div className="table-responsive"><Table className="mb-0 align-middle"><thead><tr>{playerSortHeader("name","Bowler")}{playerSortHeader("teamName","Team")}{playerSortHeader("average","Avg")}{playerSortHeader("handicap","HDCP")}{playerSortHeader("games","Games")}{playerSortHeader("pins","Pins")}{playerSortHeader("highGame","High")}{playerSortHeader("highSeries","Series")}</tr></thead><tbody>{visiblePlayers.map(p => <PlayerRow key={p.apiPlayerId} player={p}/> )}</tbody></Table></div></Card.Body></Card><p className="small text-body-secondary mt-2 mb-0">Every bowler name links directly to a player profile. Bowlers with frame data open their full BLS profile; website-only bowlers open their API league-sheet profile.</p></Tab.Pane>
   <Tab.Pane eventKey="leaders"><label>Leader category<select className="form-select mb-2" value={category} onChange={e=>{change({category:e.target.value});}}>{["Average Leaders","High Game","High Series","Total Pinfall","Sandbagger","All categories"].map(name=><option key={name}>{name}</option>)}</select></label><p className="small text-body-secondary">Top ten · Regular roster only · 1+ game. <Link className="d-block py-2" to={"/player/leaderboard?source=api&roster=regular&metric="+({"High Game":"highGame","High Series":"highSeries","Total Pinfall":"pinfall"}[category]??"average")}>Full regular roster rankings</Link></p><Row className="g-4">{(category==="Average Leaders"||category==="All categories")&&<Col xs={12} xl={6}><Card className="h-100"><Card.Header className="fw-semibold">Average Leaders</Card.Header><Card.Body className="p-0">{leaderTable(leaders.byAverage,p=>p.average,"Avg")}</Card.Body></Card></Col>}{(category==="High Game"||category==="All categories")&&<Col xs={12} xl={6}><Card className="h-100"><Card.Header className="fw-semibold">High Game</Card.Header><Card.Body className="p-0">{leaderTable(leaders.byHighGame,p=>p.highGame,"Game")}</Card.Body></Card></Col>}{(category==="High Series"||category==="All categories")&&<Col xs={12} xl={6}><Card className="h-100"><Card.Header className="fw-semibold">High Series</Card.Header><Card.Body className="p-0">{leaderTable(leaders.byHighSeries,p=>p.highSeries,"Series")}</Card.Body></Card></Col>}{(category==="Total Pinfall"||category==="All categories")&&<Col xs={12} xl={6}><Card className="h-100"><Card.Header className="fw-semibold">Total Pinfall</Card.Header><Card.Body className="p-0">{leaderTable(leaders.byPins,p=>p.pins,"Pins")}</Card.Body></Card></Col>}</Row>{(category==="Sandbagger"||category==="All categories")&&<SandbaggerLeaderboard players={allPlayers} current={data}/>}</Tab.Pane>
   </Tab.Content>
  </Tab.Container>
 </div>;
};
export default BeerLeague;
