import {useState, useSyncExternalStore, type CSSProperties, type ReactNode} from "react";
import {Modal} from "react-bootstrap";
import {ArrowDown, ArrowUp, ArrowDownUp} from "react-bootstrap-icons";
import {canRetry, getProfile, getStatus, loadFailed, retrySave, subscribe} from "../../../account-store";
import type {DataSource} from "../data-source";
import {readStorage, writeStorage} from "../safe-storage";
import {useMediaQuery} from "../use-viewport";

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
type Panel = keyof typeof labels;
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
    const [order, setOrder] = useState(loadOrder);
    const [draft, setDraft] = useState<Panel[] | null>(null);
    const [announcement, announce] = useState("");
    const status = useSyncExternalStore(subscribe, getStatus);
    const style = Object.fromEntries(order.map((id, index) => ["--order-" + id, index])) as CSSProperties;

    function move(index: number, delta: number) {
        if (!draft) return;
        const next = [...draft];
        const target = index + delta;
        [next[index], next[target]] = [next[target], next[index]];
        setDraft(next);
        announce(`${labels[next[target]]}, position ${target + 1} of ${next.length}`);
    }

    function save() {
        if (!draft) return;
        setOrder(draft);
        writeStorage(key, draft.join(",") === panels.join(",") ? null : draft.join(","));
        setDraft(null);
    }

    return <>
        {portrait && <div className="text-end mb-2">
            <button className="btn btn-outline-secondary" onClick={() => { announce(""); setDraft(order); }}>
                <ArrowDownUp aria-hidden="true"/> Arrange panels
            </button>
            {canRetry() && <div role="alert">{status} <button className="btn btn-link" onClick={retrySave}>Retry save</button></div>}
        </div>}
        <Modal show={portrait && !!draft} onHide={() => { setDraft(null); }} scrollable aria-labelledby="home-layout-title">
            <Modal.Header closeButton><Modal.Title id="home-layout-title">Arrange panels</Modal.Title></Modal.Header>
            <Modal.Body>
                <p className="small text-body-secondary">Move panels up or down on BinBin Home. Some panels only appear when data is available.</p>
                <ol className="list-group list-group-numbered">
                    {draft?.map((id, index) => <li key={id} className="list-group-item d-flex align-items-center gap-2 px-2 py-1">
                        <span className="flex-grow-1">{labels[id]}</span>
                        {[-1, 1].map(delta => {
                            const up = delta < 0;
                            const Icon = up ? ArrowUp : ArrowDown;
                            return <button key={delta} className="btn btn-outline-primary p-0 flex-shrink-0"
                                style={{width: 44, height: 44}} disabled={up ? index === 0 : index === draft.length - 1}
                                aria-label={`Move ${labels[id]} ${up ? "up" : "down"}`}
                                onClick={event => {
                                    move(index, delta);
                                    const row = event.currentTarget.closest("li");
                                    window.requestAnimationFrame(() => { row?.scrollIntoView?.({block: "nearest"}); });
                                }}><Icon aria-hidden="true"/></button>;
                        })}
                    </li>)}
                </ol>
                <span className="visually-hidden" role="status">{announcement}</span>
            </Modal.Body>
            <Modal.Footer>
                <button className="btn btn-link me-auto" onClick={() => { setDraft(panels); announce("Default order restored"); }}>Reset</button>
                <button className="btn btn-outline-secondary" onClick={() => { setDraft(null); }}>Cancel</button>
                <button className="btn btn-primary" onClick={save}>Save</button>
            </Modal.Footer>
        </Modal>
        <div className={portrait ? "home-portrait" : undefined} style={portrait ? style : {display: "contents"}}>{children}</div>
    </>;
}
