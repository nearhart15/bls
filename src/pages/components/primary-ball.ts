import {useSyncExternalStore} from "react";
import {readStorage, writeStorage} from "./safe-storage";
import {getProfile} from "../../account-store";
import {ballKey, catalogBall, type BallArtwork} from "./ball-catalog";

const key = "bls-primary-ball";
export const primaryBallMaxLength = 128;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

function readBall() {
    return (readStorage(key) ?? "").trim().slice(0, primaryBallMaxLength);
}

export function usePrimaryBall() {
    return useSyncExternalStore(subscribe, readBall, () => "");
}

export function savePrimaryBall(value: string) {
    const ball = value.trim().slice(0, primaryBallMaxLength);
    if (!writeStorage(key, ball || null)) return false;
    listeners.forEach(listener => { listener(); });
    return true;
}

const photoKey = "bls-primary-ball-photo-local";
const photoLimit = 500000;
const owner = () => getProfile() + ":" + import.meta.env.BASE_URL;

function readPhoto() {
    const raw = readStorage(photoKey);
    if (!raw || !readBall()) return "";
    try {
        const photo: unknown = JSON.parse(raw);
        if (photo && typeof photo === "object" && "owner" in photo && photo.owner === owner()
            && "model" in photo && photo.model === ballKey(readBall())
            && "data" in photo && typeof photo.data === "string"
            && photo.data.length <= photoLimit && photo.data.startsWith("data:image/jpeg;base64,")) return photo.data;
    } catch { /* Ignore corrupt local artwork. */ }
    return "";
}

export function usePrimaryBallArtwork(): BallArtwork | undefined {
    const name = usePrimaryBall();
    const custom = useSyncExternalStore(subscribe, readPhoto, () => "");
    if (!name) return;
    if (custom) return {name, src: custom, zoom: 1, custom: true};
    const model = catalogBall(name);
    if (model) return {name: model.name, src: (import.meta.env.BASE_URL || "/") + "balls/" + model.file, zoom: model.zoom, custom: false};
}

export async function savePrimaryBallPhoto(file: File) {
    const model = readBall();
    const profile = owner();
    if (!model || !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 12 * 1024 * 1024) return false;
    try {
        const bitmap = await createImageBitmap(file);
        let data: string;
        try {
            const canvas = document.createElement("canvas");
            const size = Math.min(640, bitmap.width, bitmap.height);
            canvas.width = size;
            canvas.height = size;
            const context = canvas.getContext("2d");
            if (!context) return false;
            const crop = Math.min(bitmap.width, bitmap.height);
            context.fillStyle = "#ffffff";
            context.fillRect(0, 0, size, size);
            context.drawImage(bitmap, (bitmap.width - crop) / 2, (bitmap.height - crop) / 2, crop, crop, 0, 0, size, size);
            data = canvas.toDataURL("image/jpeg", .8);
        } finally { bitmap.close(); }
        if (data.length > photoLimit || !data.startsWith("data:image/jpeg;base64,") || readBall() !== model || owner() !== profile) return false;
        if (!writeStorage(photoKey, JSON.stringify({owner: profile, model: ballKey(model), data}))) return false;
        listeners.forEach(listener => { listener(); });
        return true;
    } catch { return false; }
}

export function clearPrimaryBallPhoto() {
    if (!readPhoto() || !writeStorage(photoKey, null)) return false;
    listeners.forEach(listener => { listener(); });
    return true;
}
