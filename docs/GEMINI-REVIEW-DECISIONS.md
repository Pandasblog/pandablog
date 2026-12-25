# Independent review decisions (Panda hosted pilot)

Review target: draft PR #4, candidate 15f15ea. Scope: all 52 reviewed source files. Current fixes are a new candidate, not a production release. The reported scores are the reviewer's estimates, not measured production capacity.

## Verified findings and changes

| Review item | Decision and evidence |
|---|---|
| P0 Unicode / link amplification | Shared Unicode tag normalization validates after case folding. A conservative reference-expansion budget prevents common attacks without parsing every draft on the Worker. Actual per-asset limits at the trusted publisher remain authoritative; invalid tenant snapshots are quarantined as an explicit unavailable page, never restored from stale content. Other tenants publish; blocked generation is recorded and skipped until correction or manually retried. |
| P0 timestamps | Preserve first publish date through drafts, withdrawal and republishing, hosted and local. |
| P0 old deployments | Adopt static-only Workers Assets as canonical reader, with version URLs explicitly disabled, no branch previews or Git integration. Pages remains a holding page; no author content is uploaded there. Actual provider routing, old URL behavior and emergency withdrawal are mandatory deployment gates. Never describe this as absolute deletion of cached/downloaded copies. |
| P0 livelock | Collect transactional per-blog snapshots; accept newer valid generations and acknowledge only those used. Newer edits remain queued. |
| P0 auth/errors | Fixed-length cryptographic comparison (Cloudflare timingSafeEqual or WebCrypto verify fallback); explicit 413/500/503 and sanitized failure logging. |
| P0 deletion | Hosted delete is owner-scoped CAS, transactionally erases current post, public pointer and revision rows, queues withdrawal and reclaims quota. Immutable row identity prevents an old tab overwriting a deleted/recreated slug. Backfill migration is additive and preserves revisions. D1 backup/Time Travel retention and external copies remain separate. Local delete/outbox UX is a later parity improvement. |
| P1 recovery | Only changed drafts enter IndexedDB; successful save clears clean recovery; old drafts require a deliberate choice and cannot overwrite newer revisions/identities. Sign out clears only the current account's local recovery. Real shared-device/multi-tab checks still needed. |
| P1 assets | Static JS/CSS/login served asset-first, security headers shared, Markdown-it content hash enables immutable cache. Root and API/auth/publisher remain Worker-first. Actual invocation reduction unmeasured. |
| P1 preview | Suppress images like public renderer; reuse Markdown instance, hide unsupported hosted controls. |
| P1 orphaned articles | Portfolio and personal layout always expose all writing. |
| P1 search | Bounded local title/tag/heading/excerpt index instead of full raw corpus; label honestly states the searchable scope. No separate request or server. Full-text indexing is a later optional improvement, not a falsely advertised feature. |
| P1 template | Explicit mode and marker, no text-dependent copy replacements, build test. |
| P1 writer experience | Tolerant access-key entry, blog settings and all eight hosted footer choices, field-level validation, auto slug, honest publish status, no redundant publish API call. |
| P2 reader/portability | Article descriptions, safe XML text, 404 viewport/navigation, project heading hierarchy, active post semantics, skip link, beforeunload warning, accessible post-link dialog, safe subset of YAML front matter, non-ASCII filename fallback, portable file URLs, pinned CI actions. Syntax-highlight light background intentionally remains a high-contrast panel; visual design validation later. |

## Architectural decisions, including what not to do blindly

- **Static reader:** official Cloudflare documentation confirms static requests are free/unlimited and disabling Version URLs disables version and aliased version routes. Separate branch Previews are not the same thing; do not create them or connect reader Git builds. No paid resource activation. Do not assume sharding across 100 Workers is appropriate or that a router would be free; validate account limits, custom-domain route behavior and terms when capacity warrants it.
  - https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/
  - https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/
  - https://developers.cloudflare.com/workers/previews/
- **Automatic dispatch:** agree on coalesced, event-driven batches rather than polling CI. Keep first release manual until authenticated dispatch, scoped credentials, idempotent lease, retry/backoff, and blocked-generation handling are staged. No PAT in source and no unbounded retry automation. The publisher now records a blocked generation, so a poison pill cannot cause an endless repeat by itself.
- **Incremental rendering:** valid performance concern, but the pilot is bounded at 20 blogs and 500 posts. Never store historical published content in a public Actions cache, which can defeat withdrawal. Evaluate private, generation-bound cache on a trusted runner with invalidation, tombstones, and cold full-rerender parity once measured.
- **Auth and recovery:** invite-only access keys are acceptable only for a limited pilot. GitHub OAuth plus provider-agnostic identities is a good path; plan Google or other accessible recovery for non-developers. Passkeys optional, not the only sign-in method. Do not activate public signup before identity/recovery, rate/abuse controls, quota gates and account deletion have proven tests.
- **Data and emergency operations:** encrypted backup/export and restore drill, privacy retention schedule, operator takedown and account disable, no rollback resurrection; all required before public launch. A disabled historical preview does not guarantee erasure of browser/CDN caches or archives.
- **Capacity and telemetry:** user count/CPU/reads/rows-written/release weights are estimates until measured in a dedicated Free account. No new recurring expenditure and no artificial load on live services without permission. Begin with 20 trusted authors only after staging gates, then measure and expand deliberately.
- **No deployment:** the browser session currently has the user's other Cloudflare account, not the Panda account. Keep existing projects untouched. Actual deployment and public invite are gated on the correct account and production verification.
