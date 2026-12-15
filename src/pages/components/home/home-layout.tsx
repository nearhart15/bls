import {lazy, Suspense, useState, useSyncExternalStore, type CSSProperties, type ReactNode} from "react";
import {Modal} from "react-bootstrap";
import {createPortal} from "react-dom";
import {useOutletContext} from "react-router";
import {GripVertical} from "react-bootstrap-icons";
import {canRetry, getProfile, getStatus, loadFailed, retrySave, subscribe} from "../../../account-store";
import type {DataSource} from "../data-source";
import {readStorage, writeStorage} from "../safe-storage";
import {useMediaQuery} from "../use-viewport";

const PanelList = lazy(() => import("./panel-list"));

const labels = {
    lanes: "Tonight’s lanes",
    bowler: "Bowler & season stats",
    latest: "Last series bowled",
    standings: "Division standings",
    trend: "Recent series",
    record: "Team shout-out",
    shortcuts: "Quick links",
    news: "Shout outs",
    leagues: "Leagues & Teams",
    pins: "Pins Go Boom",
    hookers: "Hookers and Bowl",
    subs: "Subs",
};
export type Panel = keyof typeof labels;
const panels = Object.keys(labels) as Panel[];
const key = "bls-home-order-frame";

function loadOrder() {
    const saved = readStorage(key)?.split(",") ?? [];
    const known = saved.filter((id): id is Panel => panels.some(panel => panel === id));
    return [...new Set([...known, ...panels])];
}

interface Props {source: DataSource; children: ReactNode}

export default function HomeLayout({source, children}: Props) {
    const portrait = useMediaQuery("(max-width: 767px) and (orientation: portrait)");
    if (source !== "frame" || getProfile() === "Guest" || loadFailed()) return children;
    return <MobileLayout portrait={portrait}>{children}</MobileLayout>;
}

function MobileLayout({portrait, children}: {portrait: boolean; children: ReactNode}) {
    const {homeSettings, closeMenu} = useOutletContext<{homeSettings: HTMLElement | null; closeMenu: () => void}>();
    const [order, setOrder] = useState(loadOrder);
    const [draft, setDraft] = useState<Panel[] | null>(null);
    const status = useSyncExternalStore(subscribe, getStatus);
    const style = Object.fromEntries(order.map((id, index) => ["--order-" + id, index])) as CSSProperties;

    function save() {
        if (!draft) return;
        setOrder(draft);
        writeStorage(key, draft.join(",") === panels.join(",") ? null : draft.join(","));
        setDraft(null);
    }

    return <>
        {portrait && homeSettings && createPortal(
            <button className="dropdown-item d-flex align-items-center gap-2" onClick={() => {
                setDraft(order);
                closeMenu();
            }}>
                <GripVertical aria-hidden="true"/> Arrange panels
            </button>, homeSettings)}
        {portrait && canRetry() && <div role="alert">{status} <button className="btn btn-link" onClick={retrySave}>Retry save</button></div>}
        <Modal show={portrait && !!draft} onHide={() => { setDraft(null); }} scrollable aria-labelledby="home-layout-title">
            <Modal.Header closeButton><Modal.Title id="home-layout-title">Arrange panels</Modal.Title></Modal.Header>
            <Modal.Body>
                <p className="small text-body-secondary">Drag a handle to rearrange BinBin Home. Some panels only appear when data is available.</p>
                <Suspense fallback={<span role="status">Loading panels…</span>}>
                    {draft && <PanelList order={draft} onChange={setDraft} labels={labels}/>}
                </Suspense>
            </Modal.Body>
            <Modal.Footer>
                <button className="btn btn-link me-auto" onClick={() => { setDraft(panels); }}>Reset</button>
                <button className="btn btn-outline-secondary" onClick={() => { setDraft(null); }}>Cancel</button>
                <button className="btn btn-primary" onClick={save}>Save</button>
            </Modal.Footer>
        </Modal>
        <div className={portrait ? "home-portrait" : undefined} style={portrait ? style : {display: "contents"}}>{children}</div>
    </>;
}
