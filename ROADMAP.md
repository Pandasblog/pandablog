# Development roadmap

## P0: foundation
- Import pinned historical tree and verify hash. Preserve all notices.
- Audit dependencies, secrets, vendored assets, trademark/branding, Django settings and deployment security. Run isolated baseline tests, document build and performance.
- Independently fix tenant/subdomain isolation, CSRF, auth and preview token handling, media controls, sanitization, bot abuse and rate limits.
- Decide data storage and static/edge delivery architecture through measured prototypes; zero recurring cost target within quotas, no unsupported performance promises.
- Finalize ELv2 scope and contributor agreement before public release.

## P1: publishing and reader experience
- Responsive original UI, four footer phrases and two mascots; accessibility and dark themes.
- Draft recovery, autosave, scheduling, Markdown/HTML/LaTeX rendering, metadata, RSS/Atom, sitemap, custom domains and redirects.
- Markdown import/export, backups, media clipboard uploads, safe image processing and privacy-conscious analytics.
- Cache invalidation, CDN delivery, analytics aggregation, monitoring, recovery tests and load tests.

## P2: community and extensibility
- Full-text search, tag/date filters, multilingual discovery, opt-out and moderation; optional static reactions.
- Management API with scoped credentials; optional integrations, plugins and themes with a defined security model.
- Evaluate independent ideas from other publishing platforms. Prefer compatibility and simplicity over feature count.

All work is pending unless explicitly verified. See RESEARCH.md for evidence boundaries.
