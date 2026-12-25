import {canRedirect, installed} from "../../google-return";
import {useSyncExternalStore} from "react";
import {ChevronDown} from "react-bootstrap-icons";
import {canRetry, retrySave, getProfile, getStatus, loadFailed, redirectLogin, signIn, signOut, subscribe} from "../../account-store";

export default function Account() {
    const name = getProfile();
    const guest = name === "Guest";
    const status = useSyncExternalStore(subscribe, getStatus);
    return <details className="bls-appearance" open={loadFailed() || canRetry()}>
        <summary className="dropdown-item">
            Account
            <span className="bls-theme-current text-break">{name}</span>
            <ChevronDown size={14} aria-hidden="true"/>
        </summary>
        <div className="px-2 pb-2 d-grid gap-2">
            <small>{loadFailed() ? "Using guest settings until you reconnect."
                : guest ? "Sign in to save your team, player, primary ball, data source, theme and motion across devices. Guest settings stay here."
                    : installed() ? "Preferences save automatically. You stay signed in on this device until you sign out."
                    : "Preferences save automatically. Close this tab or sign out to end your session."}</small>
            {loadFailed() && <button className="btn btn-outline-primary" onClick={() => { location.reload(); }}>Reconnect</button>}
            {guest && !loadFailed() && <button className="btn btn-primary" disabled={status === "Opening Google…"}
                onClick={() => void signIn()}>Continue with Google</button>}
            {guest && !loadFailed() && canRedirect() && !installed() &&
                <button className="btn btn-outline-secondary" onClick={redirectLogin}>Sign in without a pop-up</button>}
            {!guest && <button className="btn btn-outline-secondary" onClick={() => void signOut()}>Sign out</button>}
            <small role="status">{status}</small>
            {canRetry() && <button className="btn btn-outline-primary" onClick={retrySave}>Retry save</button>}
        </div>
    </details>;
}
