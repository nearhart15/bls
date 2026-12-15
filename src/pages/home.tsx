/*
 * Home — shout-outs, tighter leagues, current-season bowlers © 2026
 */

import {Suspense, lazy, type FC} from "react";

import NewsHighlights from "./components/news/news";
import LeagueList from "./components/league/league-list";
import PlayerList from "./components/player/player-list";
import Loader from "./components/loader";

const ApiPlayerList = lazy(async () => ({default: (await import("./components/player/api-player-screens")).ApiPlayerList}));
import {useDataSource} from "./components/data-source";
import TodaysLanes from "./components/home/todays-lanes";
import BowlerLaunchpad from "./components/home/bowler-launchpad";
import HomeLayout from "./components/home/home-layout";
import "../sass/bowler-launchpad.scss";

const PINS_GO_BOOM = ["Nick", "Bindul", "Luke", "Brian"];
const HOOKERS_AND_BOWL = ["Patrick", "Greg", "Ty", "Mark"];
const REGULAR_BOWLERS = [...PINS_GO_BOOM, ...HOOKERS_AND_BOWL];

const Home: FC = () => {
    const {source} = useDataSource();
    return (
        <HomeLayout source={source}>
            <TodaysLanes/>
            <BowlerLaunchpad compact/>
            <div className="mb-3 home-news"><NewsHighlights shoutOuts /></div>

            {source === "api" ? (
                <Suspense fallback={<Loader/>}><ApiPlayerList title="Beer League Bowlers" /></Suspense>
            ) : (
                <div className="row g-3 home-rosters">
                    <div className="col-lg-5 home-leagues"><LeagueList /></div>
                    <div className="col-lg-7 d-grid gap-3 home-teams">
                        <div className="home-pins">
                            <PlayerList defaultScope="current" lockScope showTrend={false} showRating={false} includeFirstNames={PINS_GO_BOOM} title="Pins Go Boom" />
                        </div>
                        <div className="home-hookers">
                            <PlayerList defaultScope="current" lockScope showTrend={false} showRating={false} includeFirstNames={HOOKERS_AND_BOWL} title="Hookers and Bowl" />
                        </div>
                        <div className="home-subs">
                            <PlayerList defaultScope="current" lockScope showTrend={false} showRating={false} excludeFirstNames={REGULAR_BOWLERS} title="Subs" />
                        </div>
                    </div>
                </div>
            )}
        </HomeLayout>
    );
};

export default Home;
