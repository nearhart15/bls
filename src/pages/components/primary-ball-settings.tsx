import {useRef, useState, useSyncExternalStore} from "react";
import {ChevronDown} from "react-bootstrap-icons";
import {getProfile, getStatus, loadFailed, subscribe} from "../../account-store";
import {clearPrimaryBallPhoto, primaryBallMaxLength, savePrimaryBall, savePrimaryBallPhoto, usePrimaryBall, usePrimaryBallArtwork} from "./primary-ball";
import {bowlingBalls} from "./ball-catalog";
import PrimaryBallImage from "./primary-ball-image";

export default function PrimaryBallSettings() {
    const saved = usePrimaryBall();
    const artwork = usePrimaryBallArtwork();
    const [photoMessage, setPhotoMessage] = useState("");
    const [message, setMessage] = useState("");
    const input = useRef<HTMLInputElement>(null);
    const status = useSyncExternalStore(subscribe, getStatus);

    function save(value: string) {
        const ball = value.trim().slice(0, primaryBallMaxLength);
        if (!savePrimaryBall(ball)) {
            setMessage("Couldn’t save this change on your device.");
            return;
        }
        if (input.current) input.current.value = ball;
        setPhotoMessage("");
        setMessage(getProfile() === "Guest" || loadFailed()
            ? (ball ? "Saved on this device." : "Primary ball cleared.")
            : "account");
    }

    return <details className="bls-appearance">
        <summary className="dropdown-item flex-wrap">
            Primary bowling ball
            <ChevronDown className="ms-auto" size={14} aria-hidden="true"/>
            <small className="w-100 text-body-secondary text-break">{saved || "Not set"}</small>
        </summary>
        <form className="px-2 pb-2 d-grid gap-2" onSubmit={event => {
            event.preventDefault();
            if (input.current) save(input.current.value);
        }}>
            <label htmlFor="primary-ball">Brand and model</label>
            <input ref={input} id="primary-ball" type="text" className="form-control"
                defaultValue={saved} maxLength={primaryBallMaxLength} placeholder="e.g. Storm Ion Max" autoComplete="off" list="primary-ball-models"/>
            <datalist id="primary-ball-models">{bowlingBalls.map(ball => <option key={ball.name} value={ball.name}/>)}</datalist>
            <small className="text-body-secondary">{loadFailed() ? "Account unavailable. Changes apply to guest settings only."
                : getProfile() === "Guest" ? "Guest choices are saved in this browser." : "Your ball syncs to your account."}</small>
            <div className="d-flex flex-wrap gap-2">
                <button type="submit" className="btn btn-primary">Save ball</button>
                {saved && <button type="button" className="btn btn-outline-secondary" onClick={() => { save(""); }}>Clear ball</button>}
            </div>
            {saved && <div className="d-grid gap-2 border-top pt-2">
                {artwork && <div style={{width:120}}><PrimaryBallImage artwork={artwork}/></div>}
                <small>{artwork ? (artwork.custom ? "Custom photo on this device." : "Manufacturer product photo selected automatically.") : "No catalog photo yet. Add a centered photo of your ball."}</small>
                <label htmlFor="primary-ball-photo">Use your own photo (optional)</label>
                <input id="primary-ball-photo" className="form-control" type="file" accept="image/jpeg,image/png,image/webp" onChange={event => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    if (file) {
                        setPhotoMessage("Preparing photo…");
                        void savePrimaryBallPhoto(file).then(ok => { setPhotoMessage(ok ? "Photo saved on this device." : "Couldn’t use this photo. Try a JPG, PNG or WebP under 12 MB."); });
                    }
                }}/>
                <small className="text-body-secondary">Custom photos stay on this device; catalog photos sync with your selected ball.</small>
                {artwork?.custom && <button type="button" className="btn btn-outline-secondary" onClick={() => {
                    setPhotoMessage(clearPrimaryBallPhoto() ? "Custom photo removed." : "Couldn’t remove photo.");
                }}>Remove custom photo</button>}
                {photoMessage && <small role="status">{photoMessage}</small>}
            </div>}
            {message && <small role="status">{message === "account" ? status : message}</small>}
        </form>
    </details>;
}
