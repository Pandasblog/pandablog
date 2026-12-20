# Domain routing — Pages first

Status: approved architecture direction; deployment and name reservation pending.

## Phase 1: zero-cost provider hostname

Request Cloudflare Pages project `pandablog`, fallback `panda-blog`. Availability is confirmed only by project creation. Use `https://pandablog.pages.dev/blog/{tenant}/{slug}/` if assigned. Deploy only generated public artifacts, never repository root or private database. Use a dedicated Panda Cloudflare account on free plans. No paid services or domain purchases without owner approval. Public reads remain static; authenticated authoring is a separate control plane, with host-only cookies and no cookies on public reading origin. Existing renderer accepts configurable HTTPS origins. Preserve current path-based URLs.

## Phase 2: owned domain (deferred)

After owner approves registration, configure Cloudflare DNS wildcard and first-level TLS. Route exact validated hostnames to tenant IDs via a trusted mapping; reject unknown hosts. Wildcard DNS alone does not provide tenant routing. Use a host-aware edge router or supported static delivery architecture, benchmark dynamic invocation cost before enabling. Preserve old URLs with permanent redirects only after new canonical URLs are verified. Reserve platform names. Never derive canonical origins from untrusted Host headers.

## Phase 3: writer-owned domains (deferred)

Use verified ownership and Cloudflare for SaaS or equivalent supported routing. Require ownership proof and active TLS before binding, unique hostname mapping, safe removal and re-verification. Start with an admission cap of 80 custom hostnames only after confirming provider free allowance and billing safeguards. No paid overages. Keep path URLs available as fallback. Users pay their own registrar.

## Deployment and migration gates

Generate canonical URLs, RSS, Atom and sitemaps from verified configured origins. Keep stable tenant IDs independent of hostnames. Test cross-tenant isolation, unknown hosts, redirects, certificate readiness, cache separation, draft exclusion, rollback and static artifact limits. Do not expose signup or private control plane until authentication and abuse controls pass. Pages preview is not production launch. No wildcard or custom-domain infrastructure is activated by this document.
