import {BowlerSelectionContext,type BowlerSelection} from "./components/home/current-bowler";
import {useMyPlayer} from "./components/my-player";
import {readStorage} from "./components/safe-storage";
/*
 * Layout - glass nav + OLED shell (c) 2026
 */

import {lazy, Suspense, useState, type FC} from "react";
import {Link, Outlet, useLocation, useNavigate} from "react-router";
import {Nav, Navbar, NavDropdown} from "react-bootstrap";
import {ArrowClockwise} from "react-bootstrap-icons";

import "../sass/masthead.scss";
import "../sass/appearance.scss";
import "../sass/motion.scss";
import {useMotion} from "./components/motion";
import {type DataSource, useDataSource} from "./components/data-source";
import {DataSourceStatus} from "./components/data-source-status";
import Loader from "./components/loader";
import PageErrorBoundary from "./components/page-error-boundary";

const PageScene = lazy(() => import("./components/page-scene"));
const DataQualityNotice = lazy(() => import("./components/data-quality-notice"));
const QuickLinks = lazy(() => import("./components/quick-links"));

const Layout :FC = () => {
    const motion = useMotion();
    const {source, setSource} = useDataSource();
    const [navigationExpanded, setNavigationExpanded] = useState(false);
    const location = useLocation();
    const navigate = useNavigate();
    const isPlayerCompare = location.pathname === "/player/compare" || location.pathname === "/player/leaderboard";
    const linkedSource = new URLSearchParams(location.search).get("source");
    const isScoreLab = location.pathname === "/score-utils" || location.pathname === "/practice" || location.pathname === "/pinfall-input";
    const isFullLeagueInfo = location.pathname === "/beer-league" || location.pathname.startsWith("/beer-league/");
    const isTeamLeagueData = location.pathname === "/league" || location.pathname.startsWith("/league/");
    const isFrameOnlyStatsPage = location.pathname === "/player/handicap";
    // Website-only player links use an api-* id. Those profiles have no BinBin
    // counterpart, so showing the global source switch would only lead to an error.
    const isApiOnlyPlayer = location.pathname.startsWith("/player/api-");
    const displayedSource = isPlayerCompare && (linkedSource === "api" || linkedSource === "frame") ? linkedSource : source;
    function changeDataSource(next: DataSource) {
        setSource(next);
        if (isPlayerCompare && next !== displayedSource) void navigate({pathname: location.pathname, search: "?source=" + next}, {replace: true});
    }
    const [selection,selectBowler]=useState<BowlerSelection>();
    const currentSelection=selection?.entry===location.key&&selection.source===source?selection.id:undefined;
    const saved=useMyPlayer(source);
    const fallback=useMyPlayer("frame");
    const profile=/^\/player\/([^/]+)$/.exec(location.pathname)?.[1];
    const target=profile&&!["leaderboard","compare","handicap"].includes(profile)?profile:currentSelection??saved?.playerId??readStorage("bls-home-bowler-"+source)??fallback?.playerId??"ne1";
    const isStudio = location.pathname.startsWith("/studio/");
    const showDataSourceToggle = location.pathname!=="/team/compare" && !isStudio && !isScoreLab && !isFullLeagueInfo && !isTeamLeagueData && !isFrameOnlyStatsPage && !isApiOnlyPlayer;

    const pageTitle = isFrameOnlyStatsPage ? "Handicap Guide" : location.pathname === "/player" ? "Players" : null;

    const isStats = isStudio || location.pathname === "/player" || location.pathname.startsWith("/player/") || location.pathname === "/team/compare";

    const refreshApp = () => {
        window.location.reload();
    };

    return (
        <div className="bls-app">
            <div className="bls-shell">
                <Navbar expand="lg" expanded={navigationExpanded} onToggle={setNavigationExpanded} collapseOnSelect className="bls-nav" aria-label="Main navigation">
                    <div className="bls-masthead">
                        <Navbar.Brand as={Link} to="/">
                            <svg viewBox="0 0 28 36" width="28" height="36" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                <path d="M14 2c-4 0-6 2-6 6 0 3 2 6 2 9 0 4-5 6-5 12 0 3 2 5 5 5h8c3 0 5-2 5-5 0-6-5-8-5-12 0-3 2-6 2-9 0-4-2-6-6-6Z M10 13h8 M10 17h8"/>
                            </svg>
                            The Boom Board
                        </Navbar.Brand>
                    </div>
                    <div className="bls-nav-actions">
                        <button type="button" className="bls-header-refresh" onClick={refreshApp} aria-label="Clear cached data and refresh" title="Clear cached data and refresh">
                            <ArrowClockwise size={18} aria-hidden="true" />
                            <span className="d-none d-lg-inline">Refresh</span>
                        </button>
                        <Navbar.Toggle aria-controls="bls-nav" aria-expanded={navigationExpanded} aria-label="Toggle navigation" />
                    </div>
                    <Navbar.Collapse id="bls-nav">
                        <Nav className="bls-header-links">
                            <Nav.Link as={Link} eventKey="/" to="/" active={location.pathname === "/"}>Home</Nav.Link>
                            <Nav.Link as={Link} eventKey="/league" to="/league" active={isTeamLeagueData} aria-current={isTeamLeagueData ? "page" : undefined}>Team League Data</Nav.Link>
                            <Nav.Link as={Link} eventKey="/beer-league" to="/beer-league" active={isFullLeagueInfo} aria-current={isFullLeagueInfo ? "page" : undefined}>Full League Info</Nav.Link>
                            <NavDropdown title="Stats" align="end" active={isStats} id="players-nav">
                                <NavDropdown.Item as={Link} eventKey="/player" to="/player">Players</NavDropdown.Item>
                                <NavDropdown.Item as={Link} eventKey="/studio" to={isStudio?location.pathname+location.search:"/studio/"+(target.startsWith("api-")?"archive/":"binbin/")+encodeURIComponent(target)}>Stat Lab</NavDropdown.Item>
                                <NavDropdown.Item as={Link} eventKey="/player/leaderboard" to="/player/leaderboard">Leaderboard</NavDropdown.Item>
                                <NavDropdown.Item as={Link} eventKey="/player/compare" to="/player/compare">Player Compare</NavDropdown.Item>
                                <NavDropdown.Item as={Link} eventKey="/team/compare" to="/team/compare">Team Compare</NavDropdown.Item>
                                <NavDropdown.Item as={Link} eventKey="/player/handicap" to="/player/handicap">Handicap Guide</NavDropdown.Item>
                            </NavDropdown>
                            <NavDropdown title="Utilities" className="bls-utilities" align="end" active={isScoreLab} id="utilities-nav">
                                <NavDropdown.Item as={Link} eventKey="/score-utils" to="/score-utils">Series Chase</NavDropdown.Item>
                                <NavDropdown.Item as={Link} eventKey="/practice" to="/practice">Practice</NavDropdown.Item>
                                <NavDropdown.Item as={Link} eventKey="/pinfall-input" to="/pinfall-input">Pinfall Data Input</NavDropdown.Item>
                            </NavDropdown>
                            <Nav.Link as={Link} className="d-none d-lg-flex" eventKey="/settings" to="/settings" active={location.pathname === "/settings"}>Settings</Nav.Link>
                        </Nav>
                    </Navbar.Collapse>
                    {showDataSourceToggle && (
                        <div className="bls-header-sources" role="group" aria-label="Stats data source">
                            <DataSourceStatus source={displayedSource}/>
                            <button type="button" onClick={() => { changeDataSource("frame"); }} aria-pressed={displayedSource === "frame"} title="Use stats calculated from BLS frame files">
                                    BinBin Data
                                </button>
                            <button type="button" onClick={() => { changeDataSource("api"); }} aria-pressed={displayedSource === "api"} title="Use stats imported from the bowling center website">
                                A.B.C. Data
                            </button>
                        </div>
                    )}
                </Navbar>

                {isApiOnlyPlayer && <DataSourceStatus source="api"/>}
                {isFrameOnlyStatsPage && <DataSourceStatus source="frame"/>}

                <main className="bls-main" data-scroll-page={location.pathname !== "/" || undefined}>
                    {isTeamLeagueData && <h1 className="visually-hidden">Team League Data</h1>}
                    {pageTitle && <header className="bls-page-header"><h1>{pageTitle}</h1></header>}
                    <PageErrorBoundary page={location.key + displayedSource}>
                        {location.pathname !== "/" && <Suspense fallback={null}><PageScene path={location.pathname}/></Suspense>}
                        <Suspense fallback={null}><DataQualityNotice/></Suspense>
                        <Suspense fallback={<Loader/>}><BowlerSelectionContext.Provider value={id=>{selectBowler({id,source,entry:location.key});}}><Outlet context={motion}/></BowlerSelectionContext.Provider></Suspense>
                    </PageErrorBoundary>
                </main>
                <Suspense fallback={null}>
                    <QuickLinks onNavigate={() => {
                        setNavigationExpanded(false);
                        window.scrollTo({top: 0, behavior: "instant"});
                    }}/>
                </Suspense>
                <footer className="bls-footer">
                    <p className="mb-1">Contains fun data, empowers bragging rights, enables the nerds, and justifies adult money (well) spent at the Pro Shop.</p>
                </footer>
            </div>
        </div>
    )
};

export default Layout;
