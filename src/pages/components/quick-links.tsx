import {useDataSource} from "./data-source";
import "../../sass/feedback.scss";
import {useEffect, useLayoutEffect, useRef} from "react";
import {warmTabs} from "../tab-modules";
import {NavLink, useLocation} from "react-router";
import {BarChartLine, Gear, House, People, Trophy} from "react-bootstrap-icons";

const quickLinks = [
    {path: "/", title: "Home", Icon: House},
    {path: "/league", title: "Teams", Icon: People},
    {path: "/beer-league", title: "Standings", Icon: Trophy},
    {path: "/player", title: "Players", Icon: BarChartLine},
    {path: "/settings", title: "Settings", Icon: Gear},
];

export default function QuickLinks({onNavigate}: {onNavigate: () => void}) {
    const location = useLocation();
    const {source} = useDataSource();
    useEffect(() => warmTabs(source), [source]);
    const destination = useRef<string | null>(null);
    // A lazy route can leave the outgoing page visible until its code arrives.
    useLayoutEffect(() => {
        if (destination.current === location.pathname) window.scrollTo({top: 0, behavior: "instant"});
        destination.current = null;
    }, [location]);

    return <nav className="bls-quick-links d-lg-none" aria-label="Quick links">
        {quickLinks.map(({path, title, Icon}) => <NavLink key={path} to={path} onClick={event => {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            destination.current = path;
            onNavigate();
        }}>
            <Icon size={19} aria-hidden="true"/>{title}
        </NavLink>)}
    </nav>;
}
