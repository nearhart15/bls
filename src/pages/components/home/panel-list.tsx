import {closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors} from "@dnd-kit/core";
import {arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy} from "@dnd-kit/sortable";
import {CSS} from "@dnd-kit/utilities";
import {GripVertical} from "react-bootstrap-icons";
import type {Panel} from "./home-layout";

function PanelRow({id, label}: {id: Panel; label: string}) {
    const {attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging} = useSortable({id});
    return <li ref={setNodeRef}
        className={"list-group-item d-flex align-items-center gap-2 px-2 py-1" + (isDragging ? " shadow bg-primary-subtle z-3" : "")}
        style={{transform: CSS.Translate.toString(transform), transition}}>
        <span className="flex-grow-1">{label}</span>
        <button ref={setActivatorNodeRef} className="btn text-body-secondary p-0 flex-shrink-0"
            style={{width: 44, height: 44, touchAction: "none", cursor: isDragging ? "grabbing" : "grab"}}
            {...attributes} {...listeners} aria-label={`Move ${label}`}>
            <GripVertical size={24} aria-hidden="true"/>
        </button>
    </li>;
}

interface Props {
    order: Panel[];
    labels: Record<Panel, string>;
    onChange: (order: Panel[]) => void;
}

export default function PanelList({order, labels, onChange}: Props) {
    const sensors = useSensors(
        useSensor(PointerSensor, {activationConstraint: {distance: 5}}),
        useSensor(KeyboardSensor, {coordinateGetter: sortableKeyboardCoordinates}),
    );
    return <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({active, over}) => {
        if (!over || active.id === over.id) return;
        const from = order.findIndex(id => id === active.id);
        const to = order.findIndex(id => id === over.id);
        if (from >= 0 && to >= 0) onChange(arrayMove(order, from, to));
    }}>
        <SortableContext items={order} strategy={verticalListSortingStrategy}>
            <ol className="list-group list-group-numbered">
                {order.map(id => <PanelRow key={id} id={id} label={labels[id]}/>)}
            </ol>
        </SortableContext>
    </DndContext>;
}
