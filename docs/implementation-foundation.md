# Static-first foundation

This is an independently written, owner-operated prototype, not a public blogging SaaS yet. No Bear application code was copied. The historical MIT reference and associated notices remain in the repository. Original code uses the repository's Elastic-2.0 licence. The application has one direct runtime dependency, markdown-it 15.1.1 (MIT), with transitive dependencies pinned in package-lock.json: argparse (PSF-2.0), entities (BSD-2-Clause), linkify-it, mdurl, punycode.js and uc.micro (MIT). Preserve npm package licence files when redistributing dependencies. Node 24 supplies SQLite, crypto, HTTP and tests. No frameworks or public JavaScript.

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

Static export is a standalone path-preserving folder: host its root and use /blog/my-blog/. It includes CSS, RSS, Atom, sitemap, and 404. Private export includes Markdown, metadata, all revisions and queued/published intents for portability. It can contain sensitive drafts; never host this folder. Restore/import tooling remains outstanding. Back up the database using SQLite's consistent backup tools, not a raw live database copy.

## Two hosting modes

- **Self-hosted:** nginx example in deploy/nginx.conf, with read-only access to the active static directory. Set the document root to the exact current symlink, never its parent. Configure the relevant directory traversal permissions for the nginx user without opening private directories. Add HTTPS, monitoring and backups through the operator's chosen infrastructure.
- **Cloudflare:** deploy/wrangler.jsonc is an assets-only deployment template, no Worker script or database binding. Generate locally then deploy only the current static tree with an approved, pinned Wrangler version. Replace the Worker name and configure an approved staging domain. Preview URLs and workers.dev are disabled intentionally. Confirm Free account and quotas, validate active deployment, static metrics, all unknown route responses and cache withdrawal before exposing a live domain. The local outbox status means activated locally, not acknowledged by Cloudflare. No deployment, billing or account change is made by this code.

## Scope and limits

The CLI is a trusted single-owner control plane, not an authenticated multi-user web service. The SQLite schema is a starting point, not an implemented D1 adapter. The publisher rebuilds the entire bounded snapshot and serializes writers using a database transaction; it is not the distributed incremental release queue described in the architecture proposal. The static read path does not touch SQLite or render HTML. Limits: 200 blogs, 50 posts per blog, 100 KiB UTF-8 body, 14,000 files. Remote images, raw markup, custom scripts, tracking and payment modules are disabled. All eight approved footer combinations are supported. There is no public signup, web editor, scheduling, tags, redirect registry, custom domains, moderation interface, production rollback or cloud publication automation yet. No claim of 100x speed improvement until paired benchmarks exist. The next gate is multi-user authentication, tenant isolation, private draft recovery, D1 adapter, bounded publish queue, and Cloudflare staging validation. Retain private repository and no paid service policy.

```sh
npm audit --omit=dev
```
