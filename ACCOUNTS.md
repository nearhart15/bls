# Google sign-in for the Boom Board

Open **Settings → Account → Continue with Google** on the
[live site](https://nearhart15.github.io/bls/).
For local testing run `npm run dev:test` and open `http://localhost:5173/bls/`.
Use localhost because Firebase checks the hostname. If necessary run
`npm run dev:test -- --host localhost`.

## Behavior

Home Screen launches use a full-page Google sign-in. Installed apps stay
signed in until logout or site data is cleared. Browser tabs use a popup
with a full-page alternative on GitHub Pages and tab-scoped persistence.
Login and logout reload the page, so finish unsaved work first.

Google's web client must allow both exact redirect URLs below, alongside
the Firebase handler. The query forces an in-scope navigation before the
hash router starts. Firebase verifies the ID token after the app checks
the single-use state, audience and nonce.

- https://nearhart15.github.io/bls/?signin=google
- https://nearhart15.github.io/bls/preview/beer-league-pdf-import-test/?signin=google

Production guests keep
their original device settings. Preview guests use a separate key. A first login starts
with defaults. Under **Settings → My player**, pick a data source, team and name.
BinBin and A.B.C. each remember a separate default. Switching bowlers on
Home leaves your saved default in place. Use **Clear default** to return
to the previous Home behavior. The site saves each change automatically.

Each account has one Firestore document at `previewPreferences/{uid}`.
Only the home bowler IDs for each source, selected source, design, theme
modes and motion are saved. A preferred bowler grants no permissions.
Practice scores, attendance and other records are excluded. Preferences
refresh at login or reload. Saves merge only changed preferences. For the same setting, the last successful save wins across devices.
Failed writes offer a retry. Failed reads use guest settings until reconnect.

## Deployment

Firebase project `boom-board-c5cc5` uses Google Authentication and the default
Firestore database in nam5. The public SDK configuration lives in
`src/account-firebase.ts`. The deployed rules are mirrored in `firestore.rules`.
GitHub Pages does not deploy rules. Review and publish rule changes separately
in the [Firebase console](https://console.firebase.google.com/project/boom-board-c5cc5/firestore/databases/-default-/security/rules).
The rules restrict each user to their own document and allow only a single
settings string up to 4096 characters.

Production and preview use separate tab sessions and share signed-in
preferences so an account can move between the two paths. Production and preview share an origin. Firebase authorizes
the entire `nearhart15.github.io` domain. Only deploy trusted code on that origin.

To verify, sign in, change a theme, reload, and check that it persists. Sign out
and check that guest choices return. Sign in again to verify cloud restoration.
