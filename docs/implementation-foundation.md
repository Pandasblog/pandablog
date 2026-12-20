# Static-first foundation

This is an independently written, owner-operated prototype, not a public blogging SaaS yet. No Bear application code was copied. The historical MIT reference and associated notices remain in the repository. Original code uses the repository's Elastic-2.0 licence. The application has one direct runtime dependency, markdown-it 15.1.1 (MIT), with transitive dependencies pinned in package-lock.json: argparse (PSF-2.0), entities (BSD-2-Clause), linkify-it, mdurl, punycode.js and uc.micro (MIT). Preserve npm package licence files when redistributing dependencies. Node 24 supplies SQLite, crypto, HTTP and tests. No frameworks or article-reader JavaScript; optional static search uses one small same-origin script.

## Run locally (Linux/macOS)
Windows users can use WSL. The atomic local publisher uses POSIX directory symlinks. Node 24 is required.

```sh
npm ci --ignore-scripts
npm test
export PANDA_ORIGIN=https://read.example.org
export PANDA_BRAND_ORIGIN=https://panda.example.org
printf '%s\n' '{"slug":"my-blog","title":"My Panda Blog","description":"A quiet place to write."}' > /tmp/panda-blog.json
npm run panda -- blog /tmp/panda-blog.json
printf '%s\n' '{"slug":"hello","title":"Hello, Panda","body":"My first **article**.","state":"published","expectedRevision":0}' > /tmp/panda-post.json
npm run panda -- save my-blog /tmp/panda-post.json
npm run panda -- publish
node src/serve.mjs
```

Open http://127.0.0.1:8080/blog/my-blog/ for local preview. Replace example origins with your own before deployment. Source SQLite is in var/private and never served; the generated document root is var/public/current. Do not place private content or credentials inside the public tree. Set PANDA_DATA and PANDA_PUBLIC to separate trusted directories. Keep private paths accessible only to the operator. Local preview binds loopback; it is not a production server.

Save with state draft to keep edits private; publish with incrementing expectedRevision when ready; withdraw with state withdrawn and publish the snapshot again. Withdrawn posts disappear from local public output, feeds and sitemap; already cached copies cannot be recalled. A failed render keeps the previous active release. If filesystem activation happens just before database commit failure, the next publish reconciles pending events by rebuilding from authoritative revisions. This is not a cross-system atomic transaction. Source revisions are retained, not permanently erased by withdrawal.

```sh
npm run panda -- status
npm run panda -- export-static my-blog /tmp/my-blog-static
npm run panda -- export-source my-blog /tmp/my-blog-private
node scripts/benchmark.mjs
```

Static export is a standalone path-preserving folder: host its root and use /blog/my-blog/. It includes CSS, RSS, Atom, sitemap, and 404. Private export includes Markdown, metadata, all revisions and queued/published intents for portability. It can contain sensitive drafts; never host this folder. Latest-post draft-only restore/import is available; replaying full historical revisions is outstanding. Back up the database using SQLite's consistent backup tools, not a raw live database copy.

## Two hosting modes

- **Self-hosted:** nginx example in deploy/nginx.conf, with read-only access to the active static directory. Set the document root to the exact current symlink, never its parent. Configure the relevant directory traversal permissions for the nginx user without opening private directories. Add HTTPS, monitoring and backups through the operator's chosen infrastructure.
- **Cloudflare:** deploy/wrangler.jsonc is an assets-only deployment template, no Worker script or database binding. Generate locally then deploy only the current static tree with an approved, pinned Wrangler version. Replace the Worker name and configure an approved staging domain. Preview URLs and workers.dev are disabled intentionally. Confirm Free account and quotas, validate active deployment, static metrics, all unknown route responses and cache withdrawal before exposing a live domain. The local outbox status means activated locally, not acknowledged by Cloudflare. No deployment, billing or account change is made by this code.

## Scope and limits

The CLI is a trusted single-owner control plane, not an authenticated multi-user web service. The SQLite schema is a starting point, not an implemented D1 adapter. The local publisher incrementally renders changed blogs and serializes writers using a database transaction; it is not the distributed cloud release queue described in the architecture proposal. The static read path does not touch SQLite or render HTML. Limits: 200 blogs, 50 posts per blog, 100 KiB UTF-8 body, 14,000 files, 256 MiB of generated static content, and 25 MiB per file. These are local pilot safety budgets, not provider billing guarantees. Remote images, raw markup, custom scripts, tracking and payment modules are disabled. All eight approved footer combinations are supported. There is no public signup, hosted web editor, scheduling, redirect registry, custom domains, moderation interface, production rollback or cloud publication automation yet. No claim of 100x speed improvement until paired benchmarks exist. The next gate is multi-user authentication, tenant isolation, private draft recovery, D1 adapter, bounded publish queue, and Cloudflare staging validation. Retain the approved free-hosting charter; no paid service activation without explicit owner approval.

```sh
npm audit --omit=dev
```


## Incremental publication and capacity

The private SQLite publication cache records each blog's metadata and immutable published-revision fingerprint, the active release, rendering configuration and artifact SHA-256 hashes. Draft-only updates and repeated identical publication are no-ops. Changed blogs are rendered in bounded batches of ten; their unchanged files and unaffected blog files are hard-linked into a complete new release. Withdrawn paths are omitted. Hard links require a local filesystem with POSIX hard-link support; the configured public root must be trusted and must never be modified by the HTTP server or external processes. File integrity and unexpected files are checked before reuse; cache mismatch, corruption or renderer/dependency/origin changes trigger a full rebuild. The current active symlink is never a public manifest endpoint. The previous release is removed after activation, so an in-flight local request crossing the switch may need to retry; cached or downloaded copies of earlier content are outside our control.

The publisher reports rendered blogs/posts, written/reused/removed files, no-op status and static file/byte utilization. The status command reports the last activated local budget, outbox counts and estimated SQLite page allocation (not WAL size or provider usage). Utilization levels at 60%, 75% and 85% are monitoring signals; the hard local file/byte cap prevents activation. Cloudflare metering, billing safeguards, distributed queue, remote asset uploads and cache purge verification remain outstanding. The regression benchmark verifies one edited blog out of 100, 20 rendered posts instead of 2,000, at most five rewritten assets and no-op draft behavior; it does not assert machine-dependent timings or a speed advantage over Bear.

The platform homepage and About page use a plain external Feed the Panda link. Personal blog pages and individual static exports do not include the platform support prompt. No scripts, payment SDK or network calls are introduced by the link. Confirm payout readiness before public release, and add the dashboard link when the dashboard is implemented.

See [consolidated publishing](consolidated-publishing.md) for the updated feature and test scope.
