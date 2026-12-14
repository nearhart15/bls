import {useSyncExternalStore} from "react";
import {ChevronDown} from "react-bootstrap-icons";
import {canRetry, retrySave, configured, demos, getProfile, getStatus, signIn, signOut, subscribe, switchLocal} from "../../account-store";

export default function Account() {
    const name = getProfile();
    const status = useSyncExternalStore(subscribe, getStatus);
    return <details className="bls-appearance" open={status.includes("unavailable") || canRetry() || status.includes("didn’t")}>
        <summary className="dropdown-item">
            Account
            <span className="bls-theme-current text-break">{name}</span>
            <ChevronDown size={14} aria-hidden="true"/>
        </summary>
        <div className="px-2 pb-2 d-grid gap-2">
            <small>{configured
                ? "Your home bowler, data source, theme and motion sync while signed in. Closing this tab ends your session."
                : "Try separate bowler and theme settings on this device. Google and Apple sign-in aren’t connected yet."}</small>
            {configured && name === "Guest" && <>
                <button className="btn btn-outline-primary" onClick={() => void signIn("google")}>Continue with Google</button>
                <button className="btn btn-outline-primary" onClick={() => void signIn("apple")}>Continue with Apple</button>
            </>}
            {!configured && demos.map(demo => demo !== name &&
                <button key={demo} className="btn btn-outline-primary" onClick={() => { switchLocal(demo); }}>Switch to {demo}</button>)}
            {name !== "Guest" && <button className="btn btn-outline-secondary"
                onClick={() => { if (configured) void signOut(); else switchLocal(null); }}>
                {configured ? "Sign out" : "Return to guest"}
            </button>}
            <small role="status">{status}</small>
            {canRetry() && <button className="btn btn-outline-primary" onClick={retrySave}>Retry save</button>}
        </div>
    </details>;
}
