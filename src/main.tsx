/*
 * Copyright (c) 2025. Bindul Bhowmik
 * Dark mode + player routes © 2026
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import './sass/bls.scss';
import './sass/matchup-alignment.scss';
import './sass/player-list-responsive.scss';
import './sass/consistency.scss';
import './sass/controls.scss';
import './sass/open-layout.scss';

import {StrictMode, lazy} from 'react'
import {createRoot} from 'react-dom/client'
import {Route, Routes, HashRouter} from "react-router";

import {ContextCacheProvider} from "./pages/components/cache/context-cache";
import G4Provider from "./pages/components/analytics/ga4-provider";
import {ThemeProvider} from "./pages/components/theme";
import {DataSourceProvider} from "./pages/components/data-source";

import Layout from "./pages/layout";
import {readStorage} from "./pages/components/safe-storage";
import {tabModules, warmEntry} from "./pages/tab-modules";
const Settings = lazy(tabModules.settings);
const Home = lazy(tabModules.home);
const League = lazy(tabModules.league);
const Studio = lazy(tabModules.studio);
const Player = lazy(tabModules.player);
const TeamCompare = lazy(tabModules.teamCompare);
const NoPage = lazy(() => import("./pages/nopage"));
const ScoreUtils = lazy(tabModules.scores);
const BeerLeague = lazy(tabModules.standings);
const Practice = lazy(tabModules.practice);
const PinfallInput = lazy(tabModules.pinfall);

export default function App() {
    return (
        <Routes>
            <Route path="/" element={<Layout/>}>
                <Route index element={<Home/>}/>
                <Route path="/settings" element={<Settings/>}/>
                <Route path="/league/:leagueId?/:teamId?" element={<League/>}/>
                <Route path="/studio/:source/:id" element={<Studio/>}/>
                <Route path="/player/:playerId?" element={<Player/>}/>
                <Route path="/team/compare" element={<TeamCompare/>}/>
                <Route path="/score-utils" element={<ScoreUtils/>}/>
                <Route path="/practice" element={<Practice/>}/>
                <Route path="/pinfall-input" element={<PinfallInput/>}/>
                <Route path="/beer-league" element={<BeerLeague/>}/>
                <Route path="*" element={<NoPage/>}/>
            </Route>
        </Routes>
    )
}

async function start() {
    warmEntry(readStorage("bls-data-source") === "api" ? "api" : "frame");
    if (import.meta.env.ACCOUNTS) {
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
            const {initialize} = await Promise.race([
                import("./account-store"),
                new Promise<never>((_, reject) => {
                    timer = setTimeout(() => { reject(Error("Account module timed out")); }, 8000);
                }),
            ]);
            clearTimeout(timer);
            await initialize();
        } catch {
            // A failed module can also prevent Home from mounting. Keep a usable retry outside the router.
            const message = document.querySelector("#root p");
            if (message) message.textContent = "The scoreboard could not start. Check your connection and try again.";
            return;
        } finally {
            clearTimeout(timer);
        }
    }
    createRoot(document.getElementById('root')!)
        .render(
            <StrictMode>
                <HashRouter>
                    <ThemeProvider>
                        <DataSourceProvider>
                            <ContextCacheProvider>
                                <G4Provider>
                                    <App/>
                                </G4Provider>
                            </ContextCacheProvider>
                        </DataSourceProvider>
                    </ThemeProvider>
                </HashRouter>
            </StrictMode>
        );
}
void start();
