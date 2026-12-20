# Consolidated publishing milestone (December 2026)

Independent implementations inspired by user needs identified in WriteFreely, Mataroa, Publii, Blot, Pagefind, Hugo, Astro and Obsidian. No external application source was incorporated, and no package dependencies were added.

- Revisioned tags (up to eight Unicode labels), pinned posts and standalone pages; a grouped topic directory uses one extra file regardless of the number of tags. Standalone pages stay out of RSS/Atom and chronological neighbour links. Dates remain the original publication dates on edits. Changes to metadata on a draft do not affect public output. Existing SQLite databases receive default metadata via a transactional migration.
- Dedicated static search page under the reserved tags namespace. It contains only text from published revisions; normal article pages still load no scripts. A single shared script filters the search page locally using normalized case-insensitive matching. No database/search service or network search requests. This is a bounded small-blog implementation, not Pagefind integration or a scalable global search engine. Search copies visible text into its page and thus increases asset bytes; the existing file/byte capacity limits still apply. Topic-specific feeds and chunked indexes can follow real demand.
- Blog language and RTL rendering (common RTL language codes); studio labels remain English.
- Single-file Markdown import/export in Studio supports a limited safe metadata subset, rather than full YAML. Import does not automatically publish. CLI bulk folder import and backup recovery are transactional and refuse to overwrite existing slugs. Recovery imports latest posts (including withdrawn and unpublished posts) as private drafts, not publication history, dates or live URLs. backup.json still retains full source history for future recovery tooling. No media restore yet.

## CLI examples (trusted local owner only)

```sh
npm run panda -- import-markdown my-blog /path/to/markdown-folder
npm run panda -- restore-drafts my-empty-recovery-blog /path/to/export/backup.json
```

Create the destination blog first. Up to 50 regular Markdown files in a flat directory; file names or explicit metadata provide slugs. Backup recovery requires a valid format-1 JSON file under 32 MiB. No silent overwrite or automatic publication. Backups are private and must not be served publicly.

## Deployment boundary

No public auth, cross-device sync, service worker, cloud storage, ActivityPub, newsletters, paid plans or global search were introduced. Public search requires same-origin script permission in the static host CSP; routes that serve articles themselves contain no script tags. Search UI is tested with a minimal DOM simulation; full browser smoke tests remain outstanding.

Cloudflare remains the proposed production host; Vercel is an optional preview host subject to its plan eligibility, without duplicating the database. No account creation, charges or cloud deployment are performed. Existing capacity reserves are retained; actual provider limits must be observed separately.
