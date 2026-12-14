# The Boom Board

The Boom Board shows team, player, matchup and historical statistics for Pins Go Boom! and its leagues. The original application was created by Bindul Bhowmik; this fork adds full-league imports and historical views. See LICENSE for the Apache 2.0 terms.

## Appearance

Open **Utilities** and expand **Theme** to choose Blue Lane, League Sheet, Clubhouse, Scoreboard, Cardinal, Burnt Orange or Classic. Select **Light**, **Dark** or **System** underneath. The browser remembers the mode separately for each design. System follows the device setting. All themes share the same layout and mobile shortcuts. Classic is the default and keeps your existing light or dark preference. Collapse **Theme** to see the current selection in one row.

## Local development

Use Node from .nvmrc and npm from the packageManager field in package.json.

```powershell
npm ci --ignore-scripts
npm run dev:test
```

Open the local URL printed by Vite, normally http://127.0.0.1:5173/bls/. Test-copy mode uses the shared public data settings and sends analytics in GA test mode. Development mode keeps its local /data/ override. Client VITE_ settings are public and must never contain credentials.

To inspect a production-style build with analytics in test mode:

```powershell
npm run build:test
npm run preview -- --host 127.0.0.1 --port 4173
```

## Validation

```powershell
npm run check
```

This runs lint, behavioral regression tests, TypeScript, a production build and bundle budgets. Nine existing advisory lint warnings remain; new warnings fail the budget. See [TESTING.md](TESTING.md) for source integration checks and data-quality behavior, and [CLEANUP-PROGRESS.md](CLEANUP-PROGRESS.md) for the consolidation ledger.

## Data and caching

BinBin frame data loads from https://bls.bindul.name/data/. A.B.C. league-sheet data and split LeagueSecretary history are generated under public/data. Both sources remain available because they provide different detail and historical coverage.

The React fetch hook and domain loaders share the application cache. Requests are deduplicated, partial results are retried, and derived player data expires with its oldest source. Refresh reloads the application and its cache. Shared frame facts and statistics projections feed the different views.

Original PDF/JSON source archives stay in Git for reprocessing. Production builds copy current beer-league.json, player-history-index.json, players/*.json and league-week-history.json, alongside normal icons/theme/security assets. Raw PDF archives, raw season snapshots, raw history index.json and the obsolete player-history.json are excluded from deployment. Published raw-archive URLs are therefore retired; the underlying files remain in this repository.

## Delivery and imports

check.yml validates pull requests and main/preview branch pushes on Windows and Ubuntu. Feature branches use PR checks, avoiding duplicate push/PR matrices. The legacy audit status is retained as a dependent gate; dependency installation/auditing happens in validation rather than a separate duplicate workflow. The scheduled audit, CodeQL and Scorecard remain separate checks.

One reusable deploy-pages.yml workflow publishes the exact artifact assembled after validation. Every artifact contains production plus preview/beer-league-pdf-import-test/, so production publications retain the preview. The Linux validation job also validates the companion source before assembling both builds. The publisher uses one shared Pages concurrency group. Validated preview pushes dispatch the main workflow for publication, respecting the existing main-only github-pages environment protection.

Current standings refresh on schedule or manual dispatch. Beer and LeagueSecretary history backfills and live source discovery are manual operations against main. All data writers use commit-import.mjs: unchanged generated data exits without publishing; changed data is committed and explicitly dispatches check.yml. GitHub permits workflow_dispatch from GITHUB_TOKEN-created commits: [GitHub token behavior](https://docs.github.com/en/actions/concepts/security/github_token).

When rolling this branch out, synchronize the preview branch's workflow changes as well, so its obsolete standalone publisher is retired. Existing job names check (ubuntu-latest), check (windows-latest), and audit are retained. An administrator should verify any workflow-name-specific branch protection requirements before merging; the connected integration cannot read classic branch-protection settings. No remote settings or deployments are changed by local validation.

## Original data tooling

The upstream frame data is maintained separately with [BLS Data Management](https://github.com/bindul/bls-dm). Historical review findings are retained in [CHANGES.md](CHANGES.md).

## Pinfall Data Input

The `/pinfall-input` utility starts with BinBin's Winter 2026–27 Thursday Beer League, after the Fall 2026 placement weeks. The current Fall league and all older leagues are excluded; later beer leagues appear as Bindul publishes them. The utility uses BinBin's published league, team, week, and roster for Pins Go Boom! and Hookers & Bowl. Only nights in the past seven local calendar days or future scheduled nights are selectable. One scorecard image covers one bowler's three games; up to four bowlers can be reviewed for a night. The browser reads outlined pins as standing after the first ball and green pins as hit on the second ball. For future nights without BinBin scores, it also reads frame marks from the photo for manual review. Each detected deck must match the frame marks before confirmation. Images remain in browser memory and are not published.

To open the form and save directly, [create a fine-grained personal access token](https://github.com/settings/personal-access-tokens/new) owned by `nearhart15`, restricted to the `bls` repository, with **Contents: Read and write**. Paste that token into the form's access-string field and share it only with the score entrant. The token is kept in page memory and is not saved in the repository, browser storage, or score file. GitHub must permit direct writes to `main` for this flow. The form reads the latest `public/data/pinfall-leaves.json`, refuses any previously published bowler/week, and commits the new file with GitHub's current SHA. If branch rules reject direct writes, a branch-and-PR workflow is required. A player's latest scorecard prefers a BLS entry with pin data from the same or a newer date, and otherwise shows BinBin's recorded outing. Pin details appear in the player's pinfall section; BinBin career statistics, standings, and opponent data remain unchanged.
