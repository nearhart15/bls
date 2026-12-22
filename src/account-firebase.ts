import {installed} from "./google-return";
import {initializeApp} from "firebase/app";
import {
    browserLocalPersistence, browserPopupRedirectResolver, browserSessionPersistence, GoogleAuthProvider,
    initializeAuth, onAuthStateChanged, signInWithCredential, signInWithPopup, signOut,
} from "firebase/auth";

// Public web app identifiers. Firestore authorization is enforced by firestore.rules.
const production = import.meta.env.MODE === "production" && import.meta.env.BASE_URL === "/bls/";
const name = production ? "boom-board" : "boom-board-preview";
const app = initializeApp({
    apiKey: "AIzaSyBzH4vhDq8j7wA3nA4dPJhVHEGLoATtWUk",
    authDomain: "boom-board-c5cc5.firebaseapp.com",
    projectId: "boom-board-c5cc5",
    appId: "1:378489326386:web:0617a2d398d2d16126652b",
}, installed() ? name + "-installed" : name);
const auth = initializeAuth(app, {persistence: installed() ? browserLocalPersistence : browserSessionPersistence});

export async function completeLogin(token: string) {
    await signInWithCredential(auth, GoogleAuthProvider.credential(token));
}

export async function currentUser() {
    await auth.authStateReady();
    return auth.currentUser;
}

export async function preferences(uid: string) {
    const {doc, getDoc, getFirestore, runTransaction} = await import("firebase/firestore/lite");
    const ref = doc(getFirestore(app), "previewPreferences", uid);
    const snapshot = await getDoc(ref);
    const encoded: unknown = snapshot.get("settings");
    if (snapshot.exists() && typeof encoded !== "string") throw Error("Invalid preferences");
    const saved: unknown = typeof encoded === "string" ? JSON.parse(encoded) : {};
    return {
        saved,
        async save(values: Record<string, string>, changed: string[]) {
            if (auth.currentUser?.uid !== uid) throw Error("Session changed");
            await runTransaction(getFirestore(app), async transaction => {
                const current = await transaction.get(ref);
                const raw: unknown = current.get("settings");
                if (current.exists() && typeof raw !== "string") throw Error("Invalid preferences");
                const latest: unknown = typeof raw === "string" ? JSON.parse(raw) : {};
                if (!latest || typeof latest !== "object" || Array.isArray(latest)) throw Error("Invalid preferences");
                for (const key of changed) {
                    if (Object.prototype.hasOwnProperty.call(values, key)) Reflect.set(latest, key, values[key]);
                    else Reflect.deleteProperty(latest, key);
                }
                transaction.set(ref, {settings: JSON.stringify(latest)});
            });
        },
    };
}

export function watchUser(uid: string) {
    onAuthStateChanged(auth, user => {
        if (user?.uid !== uid) location.reload();
    });
}

export async function login() {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({prompt: "select_account"});
    await signInWithPopup(auth, provider, browserPopupRedirectResolver);
}

export async function logout() {
    await signOut(auth);
}
