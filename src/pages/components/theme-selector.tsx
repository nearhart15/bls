import {Check2, CircleHalf, MoonStarsFill, SunFill} from "react-bootstrap-icons";
import {designIds, designs, useTheme} from "./theme";

const modes = [
    {value: "system", label: "System", Icon: CircleHalf},
    {value: "light", label: "Light", Icon: SunFill},
    {value: "dark", label: "Dark", Icon: MoonStarsFill},
] as const;

export default function ThemeSelector() {
    const {design, preference, chooseDesign, chooseMode} = useTheme();
    return (
        <div className="bls-appearance">
            <fieldset>
                <legend>Theme</legend>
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
        </div>
    );
}
