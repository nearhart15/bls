import "../../sass/feedback.scss";
import {NavLink} from "react-router";
import {BarChartLine, Gear, House, People, Trophy} from "react-bootstrap-icons";

const quickLinks = [
    {path: "/", title: "Home", Icon: House},
    {path: "/league", title: "Teams", Icon: People},
    {path: "/beer-league", title: "Standings", Icon: Trophy},
    {path: "/player", title: "Players", Icon: BarChartLine},
    {path: "/settings", title: "Settings", Icon: Gear},
];

export default function QuickLinks({onNavigate}: {onNavigate: () => void}) {
    return <nav className="bls-quick-links d-lg-none" aria-label="Quick links">
        {quickLinks.map(({path, title, Icon}) => <NavLink key={path} to={path} onClick={onNavigate}>
            <Icon size={19} aria-hidden="true"/>{title}
        </NavLink>)}
    </nav>;
}
