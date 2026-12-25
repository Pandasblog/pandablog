# Hosted pilot: deployment gates and operator runbook

This is the first multi-user hosted implementation. It is an invitation-only pilot, not a general-public signup release. The local CLI and Studio remain standalone.

## Architecture and boundaries

- The existing Panda Pages project serves only generated static HTML, CSS, feeds, sitemaps and search data. The separate authoring Worker has a dedicated D1 database; no reader accesses D1 or invokes that Worker for articles.
- Private pilot accounts are provisioned by an operator using randomly generated 256-bit access keys (SHA-256 hashes stored in D1). Sessions use short-lived Secure, HttpOnly, SameSite=Strict host-only cookies, exact-Origin POST validation and a per-session CSRF token. The pilot has no public automated account registration. Credentials must be delivered privately; account recovery/rotation is operator-managed.
- Every author-facing database query is scoped to the authenticated owner. A unique site slug cannot be reassigned through the API. The publication API is separately authenticated and reads only immutable public revisions, never drafts or account records. Saving a private update leaves its earlier published revision visible.
- Pilot caps: 20 accounts, one blog per account, 25 posts per blog, 32 KiB of body per post, last 20 revisions plus the current published revision if older. CSS customization, hosted private GitHub import, media uploads, arbitrary scripts and technical process adapters remain unavailable on hosted pilot; existing local functionality is unchanged. Hosted design presets and Panda footer are enabled. The local editor previews Markdown without a network request while using the hosted browser bundle.
- No paid plans, no R2, no third-party analytics, no compute per static reader hit. Rate bindings approximate per-location limits; they do not guarantee a global anti-abuse quota. Public readers see a bounded generated snapshot, not user-generated executable code.

## Deployment prerequisites (dedicated Panda account only)

1. Confirm the existing Pages project `pandablog` is active at `https://pandablog-6ed.pages.dev` and its free plan. **Disable automatic Git deployments on all branches** before activating the snapshot publisher, so a holding-page build cannot overwrite published blogs. Do not touch another account or project.
2. Create the dedicated free D1 database `panda-hosted` and writer Worker `panda-studio` in that same account. Copy `hosted/wrangler.example.jsonc` to the ignored `hosted/wrangler.jsonc` with the real Worker origin and DB ID. Reader and author origins must differ. Check rate-limit namespaces are unique within the account.
3. Install dependencies with `npm ci --ignore-scripts`. Build the private Studio static assets with `node hosted/build.mjs`. Only that isolated output is bound to the author Worker.
4. With a scoped credential on the dedicated account and pinned Wrangler 4.177.0, apply `wrangler d1 migrations apply panda-hosted --remote --config hosted/wrangler.jsonc`, set a random 64-hex `PUBLISH_KEY` via Wrangler secret (never commit or log it), and deploy with `wrangler deploy --config hosted/wrangler.jsonc`. Keep public signup off.
5. Generate a private invite file outside the Git repository: `node hosted/provision-account.mjs /private/location/pilot.json`. Execute only the generated SQL in the dedicated database, deliver the access key directly to the invited person and protect/delete the private file as appropriate. Never use a sample credential in production.
6. Log in on a physical device, prepare a harmless test draft, publish a harmless article, and run the publisher operator command. Verify a second account cannot see saved drafts; check actual Worker CPU/limits. Revoke the test credential after validation if no longer required.

## Static snapshot operator

Run `node hosted/publisher.mjs` in a trusted environment with pinned Wrangler 4.177.0 on PATH, Cloudflare account and Pages deployment token scoped to the dedicated account, `PANDA_STUDIO_ORIGIN`, `PANDA_PUBLIC_ORIGIN`, `PANDA_PAGES_PROJECT=pandablog`, and `PANDA_PUBLISH_KEY` matching the Worker secret. Only if changes are queued will the process collect public rows, render a complete snapshot into a private temporary directory, upload through the existing Pages project and check the release manifest at the production alias. No source database/draft upload. A failed verification leaves generation pending. Do not run another publisher concurrently.

The manual workflow is intentionally not scheduled until deployment credentials, account boundaries and withdrawal/recovery gates are verified. It can be scheduled as a bounded, coalesced batch after acceptance; hourly runs are an initial option, with publication status honest about pending state. Do not create a CI invocation per autosave, and never claim a publish is live before verification.

Public withdrawal takes effect only on a successful static deployment; old copies/preview deployment URLs may retain published material. Before expanding invitations, verify an emergency removal path, delete obsolete deployment copies through the dedicated account where appropriate, and define takedown/recovery operations. No claim of instant global deletion. Never roll back to a snapshot that restores a withdrawn post.

## Evidence and release gates

The 34 committed tests pass, including deterministic integration tests against SQLite's D1-shaped interface (auth, CSRF, tenancy, public-only snapshots, revision conflicts, withdrawal, bounds and safe rendering). Wrangler validates the Worker bundle and the migration locally. A separate local Workerd test confirmed sign-in, blog creation, publication revision and public snapshot using an actual D1 binding. A 390px Chromium test confirmed sign-in, blog creation, local preview, private draft save, queue publication and sign out. These do not establish production Cloudflare deployment or load performance. A real hosted sign-in-to-publication, proper abuse controls, emergency removal, backup/restore and quota/CPU tests must pass before opening general signup.
