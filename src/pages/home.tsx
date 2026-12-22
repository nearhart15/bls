/*
 * Home — shout-outs, tighter leagues, current-season bowlers © 2026
 */

import { type FC, useRef } from "react";

import {useHomeScroll} from "./components/home/use-home-scroll";
import NewsHighlights from "./components/news/news";
import { Link, useNavigate } from "react-router";
import { usePlayerIndexData } from "./components/player/use-player-index-data";
import { useDataSource } from "./components/data-source";
import TodaysLanes from "./components/home/todays-lanes";
import BowlerLaunchpad from "./components/home/bowler-launchpad";
import HomeLayout from "./components/home/home-layout";
import "../sass/bowler-launchpad.scss";

const Home: FC = () => {
  const { source } = useDataSource();
  const navigate = useNavigate();
  const page = useRef<HTMLDivElement>(null);
  useHomeScroll(page);
  const { data } = usePlayerIndexData(source);
  return (
    <div className="story-home" ref={page}>
    <HomeLayout source={source}>
      <TodaysLanes />
      <BowlerLaunchpad compact />

      <form
        className="home-leagues card mb-3 p-3 d-flex flex-row flex-wrap gap-2 align-items-center"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          void navigate(
            "/player?q=" +
              encodeURIComponent(
                event.currentTarget.querySelector("input")?.value ?? "",
              ),
          );
        }}
      >
        <label className="directory-title" htmlFor="home-directory">Find a bowler</label>
        <input id="home-directory"
          name="q"
          type="search"
          className="form-control flex-grow-1"
          style={{ width: 160 }}
          aria-label="Search player directory"
          placeholder="Search player directory"
        />
        <button className="btn btn-primary">Search</button>
        <Link to="/player">
          View all {source === "api" && data ? data.length + " " : ""}bowlers
        </Link>
      </form>
      <div className="mb-3 home-news">
        <NewsHighlights shoutOuts />
      </div>
    </HomeLayout>
    </div>
  );
};

export default Home;
