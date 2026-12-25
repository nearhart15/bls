const MAX_KEY_LENGTH = 80;
const MAX_VALUE_LENGTH = 4096;
const LOCAL_BALL_PHOTO_KEY = "bls-primary-ball-photo-local";
function maxValueLength(key: string) {
    return key === LOCAL_BALL_PHOTO_KEY ? 550000 : MAX_VALUE_LENGTH;
}
const SAFE_KEY = /^[A-Za-z0-9._-]+$/;

function validKey(key: string): boolean {
    return key.length > 0 && key.length <= MAX_KEY_LENGTH && SAFE_KEY.test(key);
}

interface ProfileStorage {
    keys: Set<string>;
    read(key: string): string | null;
    write(key: string, value: string | null): boolean;
}
let profile: ProfileStorage | undefined;
export function setProfileStorage(storage: ProfileStorage) {
    profile = storage;
}

export function readStorage(key: string): string | null {
    if (!validKey(key)) return null;
    if (profile?.keys.has(key)) return profile.read(key);
    try {
        const value = localStorage.getItem(key);
        return value != null && value.length <= maxValueLength(key) ? value : null;
    } catch {
        return null;
    }
}

export function writeStorage(key: string, value: string | null): boolean {
    if (!validKey(key) || (value !== null && value.length > maxValueLength(key))) return false;
    if (profile?.keys.has(key)) return profile.write(key, value);
    try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
        return true;
    } catch {
        return false;
    }
}
