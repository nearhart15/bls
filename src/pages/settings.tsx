import '../sass/night.scss';
import {useOutletContext} from "react-router";
import {useDataSource} from "./components/data-source";
import {PanelSettings} from "./components/home/home-layout";
import type {useMotion} from "./components/motion";
import PlayerSettings from "./components/player-settings";
import PrimaryBallSettings from "./components/primary-ball-settings";
import ThemeSelector from "./components/theme-selector";
import "../sass/settings.scss";

export default function Settings() {
    const motion = useOutletContext<ReturnType<typeof useMotion>>();
    const {source} = useDataSource();
    return <section className="bls-settings-page mx-auto d-grid gap-3" aria-labelledby="settings-title">
        <h1 id="settings-title" className="h3 mb-0">Settings</h1>
        <ThemeSelector {...motion}/>
        <PlayerSettings/>
        <PrimaryBallSettings/>
        <PanelSettings source={source}/>
    </section>;
}
