# Google sign-in for the Boom Board preview

Open **Utilities → Account → Continue with Google** on the
[published preview](https://nearhart15.github.io/bls/preview/beer-league-pdf-import-test/).
For local testing run `npm run dev:test` and open `http://localhost:5173/bls/`.
Use localhost because Firebase checks the hostname. If necessary run
`npm run dev:test -- --host localhost`.

## Behavior

Google sign-in opens a popup. Login and logout reload the page, so finish
unsaved work first. The session lasts for the browser tab. The preview keeps
guest preferences on the device under a separate key. A first login starts
with defaults. Choose a bowler on the home page, then set the theme and
motion under Utilities. The preview saves each change automatically.

Each account has one Firestore document at `previewPreferences/{uid}`.
Only the home bowler IDs for each source, selected source, design, theme
modes and motion are saved. A preferred bowler grants no permissions.
Practice scores, attendance and other records are excluded. Preferences
refresh at login or reload. The last successful save wins across devices.
Failed writes offer a retry. Failed reads use guest settings until reconnect.

## Deployment

Firebase project `boom-board-c5cc5` uses Google Authentication and the default
Firestore database in nam5. The public SDK configuration lives in
`src/preview-firebase.ts`. The deployed rules are mirrored in `firestore.rules`.
GitHub Pages does not deploy rules. Review and publish rule changes separately
in the [Firebase console](https://console.firebase.google.com/project/boom-board-c5cc5/firestore/databases/-default-/security/rules).
The rules restrict each user to their own document and allow only a single
settings string up to 4096 characters.

The Vite preview plugin enables accounts in test-copy mode and the published
preview path only. Production and preview share an origin. Firebase authorizes
the entire `nearhart15.github.io` domain. Only deploy trusted code on that origin.

To verify, sign in, change a theme, reload, and check that it persists. Sign out
and check that guest choices return. Sign in again to verify cloud restoration.
