import {lazy} from "react";
import {Check2, ChevronDown, CircleHalf, MoonStarsFill, SunFill} from "react-bootstrap-icons";
import {designIds, designs, useTheme} from "./theme";

import {playAccent, choices, type useMotion} from "./motion";

const Account = import.meta.env.ACCOUNTS ? lazy(() => import("./account")) : null;

const modes = [
    {value: "system", label: "System", Icon: CircleHalf},
    {value: "light", label: "Light", Icon: SunFill},
    {value: "dark", label: "Dark", Icon: MoonStarsFill},
] as const;

export default function ThemeSelector({motion, chooseMotion}: ReturnType<typeof useMotion>) {
    const {design, preference, chooseDesign, chooseMode} = useTheme();
    return (
        <>
            {Account && <Account/>}
            <details className="bls-appearance">
                <summary className="dropdown-item">
                    Theme
                    <span className="bls-theme-current">{designs[design]} · {modes.find(mode => mode.value === preference)?.label}</span>
                    <ChevronDown size={14} aria-hidden="true"/>
                </summary>
                <fieldset>
                    <legend className="visually-hidden">Theme</legend>
                    {designIds.map(id => (
                        <label key={id} className="bls-design-choice">
                            <input className="visually-hidden" type="radio" name="bls-design" value={id}
                                checked={design === id} onChange={() => { chooseDesign(id); }}/>
                            <span className={"bls-swatch bls-swatch-" + id} aria-hidden="true"/>
                            {designs[id]}
                            {design === id && <Check2 size={18} aria-hidden="true"/>}
                        </label>
                    ))}
                </fieldset>
                <fieldset>
                    <legend>Mode for {designs[design]}</legend>
                    <div className="bls-mode-options">
                        {modes.map(({value, label, Icon}) => (
                            <label key={value}>
                                <input className="visually-hidden" type="radio" name="bls-mode" value={value}
                                    checked={preference === value} onChange={() => { chooseMode(value); }}/>
                                <Icon aria-hidden="true" size={14}/>
                                {label}
                            </label>
                        ))}
                    </div>
                </fieldset>
            </details>
            <div className="bls-appearance">
                <fieldset>
                    <legend>Motion</legend>
                    <div className="bls-mode-options">
                        {choices.map(value => <label key={value}>
                            <input className="visually-hidden" type="radio" name="bls-motion" value={value}
                                checked={motion === value} onChange={() => { chooseMotion(value); }}/>
                            {value}
                        </label>)}
                    </div>
                </fieldset>
                <button type="button" className="bb-preview dropdown-item" onClick={event => {
                    playAccent(event.currentTarget.querySelector(".bb-sample"));
                }}>Replay preview <span className="bb-sample" aria-hidden="true">X · / · X</span></button>
            </div>
        </>
    );
}
