# Panda Studio: local authoring milestone

Run with Node 24+ from the repository root:

```sh
npm ci --ignore-scripts
PANDA_ORIGIN=https://pandablog-6ed.pages.dev PANDA_BRAND_ORIGIN=https://pandablog-6ed.pages.dev npm run studio
```

Open http://127.0.0.1:8090. On Windows PowerShell set the two variables with `$env:PANDA_ORIGIN="https://pandablog-6ed.pages.dev"` and `$env:PANDA_BRAND_ORIGIN=$env:PANDA_ORIGIN` before running `npm run studio`. Use a distinct private data directory and public output directory if overriding defaults. The existing static preview command can serve the generated files separately.

## Implemented

- Pika-inspired distraction-free writing: responsive Markdown editor, formatting controls, internal links to currently published posts, searchable posts, live server-rendered safe HTML preview, focus mode, and three reader-preview palettes. Original visual design; not a WYSIWYG clone.
- Obsidian-inspired ownership: browser IndexedDB recovery for text and compressed local images, explicit save to SQLite, Markdown import and export with Hugo-style front matter, and a separate private JSON draft bundle containing image bytes. Image attachments are local-only; publication is blocked while attached images are present. Export or remove them before publishing. The bundle is an export format, not an implemented restore/import pipeline.
- Hugo-inspired publishing: reading time, heading anchors, generated article outline and neighbouring article navigation, all calculated during publication from published revisions only.
- Astro-inspired static delivery: no authoring scripts, private state, image drafts or APIs in the public blog artifacts. Unchanged files are reused; a post title edit may additionally update links on adjacent posts.
- Security boundary: loopback bind, strict host and origin checks, per-process unpredictable token, bounded JSON, no CORS, restricted static allowlist, no external image loading, CSP, no-store, no HTML injection from raw Markdown. Local-only trusted owner mode; not suitable for proxying or public hosting.

## Remaining production gates

Authenticated accounts, tenant isolation at the web API boundary, actual cloud persistence and autosave across devices, image object storage/upload and media library, persisted public themes, full archive and media restoration, topic-specific feeds, scheduled publishing, shareable expiring drafts, discovery moderation, custom domains, and deployment automation remain separate implementation work in PR #1. Do not expose this local studio or its private database through Pages or Workers. No public author signup or cloud deployment is implemented by this milestone.

Automated coverage verifies owner API, CSRF/origin rejection, safe preview, optimistic conflict rejection, draft exclusion, public output, withdrawal and static navigation. Local browser UI validation is separate from API tests.

See [consolidated publishing](consolidated-publishing.md) for revisioned topics, standalone pages, pinned posts, local full-text search, Markdown metadata and CLI bulk draft recovery.
