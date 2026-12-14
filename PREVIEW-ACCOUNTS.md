# Boom Board preview accounts

Only `npm run dev:test`, `npm run build:test` and the published preview base
`/bls/preview/beer-league-pdf-import-test/` enable Utilities → Account.
A standard build excludes the account UI and SDK.

## Try profiles without credentials

Choose Demo 1, set your home bowler and theme, then switch to Demo 2.
Return to Demo 1 to check your choices. Switching reloads the page.
Guest and both demos start from existing device preferences and write to
separate preview keys. They are local simulations and provide no authentication.

## Enable provider sign-in

1. Create a dedicated Supabase preview project. In Authentication → URL Configuration,
   allow the exact preview URL below and the development URL if needed.
   Use the preview URL as the site URL.
   - `https://nearhart15.github.io/bls/preview/beer-league-pdf-import-test/`
   - `http://127.0.0.1:5173/bls/`
2. Enable [Google](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
   with a web OAuth client and [Apple](https://supabase.com/docs/guides/auth/social-sign-in/auth-apple)
   with an Apple Developer App ID, Services ID and signing key. Register the callback
   shown by Supabase for both providers, normally
   `https://PROJECT_REF.supabase.co/auth/v1/callback`. Keep provider secrets in
   Supabase. Renew the Apple web client secret every six months.
3. For local testing put the following **public** values in ignored `.env.local`.
   For Pages put these two values in the preview branch's `.env` and rebuild.
   The shared workflow builds the published preview in production mode.
   Never use a service role key, secret key or provider credential here.

   ```dotenv
   BLS_AUTH_URL=https://PROJECT_REF.supabase.co
   BLS_AUTH_KEY=sb_publishable_REPLACE_ME
   ```

4. Restart Vite. Test both providers, cancel a sign-in, sign out and reload.
   Confirm a second browser loads the same settings for the same account.
   Apple Hide My Email can lead to a separate account. See
   [identity linking](https://supabase.com/docs/guides/auth/auth-identity-linking).

## Scope

PKCE sign-in returns to the preview home page. The SDK stores the session in
tab-scoped session storage. Signed-in profiles start with defaults. Settings
load at sign-in or reload and save as a single snapshot on change. Concurrent
sessions use the last successful save. There is no live cross-device refresh.

Only home bowler IDs for each source, selected source, design, theme modes and
motion are saved in Supabase user metadata under `boom_board_preview`.
No table migration is needed. Metadata is editable by the user. A chosen bowler
does not prove ownership or grant permissions. Scores, attendance and practice
records remain outside this feature. Production and preview share an origin.
Use a separate origin before relying on browser storage as a security boundary.
