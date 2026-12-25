import {useRef, useState, useSyncExternalStore} from "react";
import {ChevronDown} from "react-bootstrap-icons";
import {getProfile, getStatus, loadFailed, subscribe} from "../../account-store";
import {readStorage, writeStorage} from "./safe-storage";

const key = "bls-primary-ball";
const maxLength = 128;

export default function PrimaryBallSettings() {
    const [saved, setSaved] = useState(() => readStorage(key) ?? "");
    const [message, setMessage] = useState("");
    const input = useRef<HTMLInputElement>(null);
    const status = useSyncExternalStore(subscribe, getStatus);

    function save(value: string) {
        const ball = value.trim().slice(0, maxLength);
        if (!writeStorage(key, ball || null)) {
            setMessage("Couldn’t save this change on your device.");
            return;
        }
        setSaved(ball);
        if (input.current) input.current.value = ball;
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
                defaultValue={saved} maxLength={maxLength} placeholder="e.g. Storm Ion Max" autoComplete="off"/>
            <small className="text-body-secondary">{loadFailed() ? "Account unavailable. Changes apply to guest settings only."
                : getProfile() === "Guest" ? "Guest choices are saved in this browser." : "Your ball syncs to your account."}</small>
            <div className="d-flex flex-wrap gap-2">
                <button type="submit" className="btn btn-primary">Save ball</button>
                {saved && <button type="button" className="btn btn-outline-secondary" onClick={() => { save(""); }}>Clear ball</button>}
            </div>
            {message && <small role="status">{message === "account" ? status : message}</small>}
        </form>
    </details>;
}
