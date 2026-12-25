# Panda Blog ʕ◕ω◕ʔ

**Your corner of the web. Write, build, share.**

Minimal by design. Fast by architecture. Independent by principle.

Panda Blog is a lightweight, static-first personal website and blogging engine in development. Create a simple introduction page, a technical blog or a developer portfolio without maintaining a frontend framework. We aim to keep official hosted blogging free, without premium feature tiers or third-party advertising. Free access is a fundamental goal, not a promotional offer. Our [commitment](CHARTER.md#our-commitment) explains how we approach sustainable hosting.

## What makes Panda different?

- **Static-first:** pre-generated HTML, CSS, RSS, Atom and sitemaps. Ordinary public article requests need neither a database nor JavaScript.
- **Incremental publishing:** render changed blogs, reuse unchanged artifacts and activate verified local releases.
- **A quiet writing space:** Markdown, live preview, focus mode, local draft recovery and local image compression in Panda Studio.
- **Organize your writing:** multiple local blogs, standalone pages, pinned posts, Unicode tags, topic directories, heading navigation and reading time.
- **Search without a search server:** per-blog static full-text search loads a small shared script only on the search page.
- **Your writing belongs to you:** Markdown import/export, static site exports, private source backups and draft-only recovery.
- **Accessible by design:** responsive layouts, native HTML and support for common right-to-left languages.
- **Small dependency footprint:** one direct runtime package, Markdown-it, with Node.js built-in SQLite, HTTP and cryptography.

## Make it yours

- **Classic blog:** chronological articles, tags, search and feeds.
- **Personal website:** publish a standalone page with slug `home` to make your introduction the homepage. A separate Blog link appears only when articles exist.
- **Developer portfolio:** publish Projects, Uses, Now, Resume or other Markdown pages; published standalone pages appear in navigation.
- **GitHub projects:** import explicitly named public repositories into an editable Studio draft. Experimental private metadata import requires a manually configured short-lived installation token and explicit disclosure choices; it is local-only, not a hosted account connection.
- **Git-friendly content:** Markdown files can be kept in a Git checkout and manually imported/exported. Automatic Git synchronization is not implemented.

See [developer websites](docs/developer-sites.md). These additions were merged in [PR #3](https://github.com/Pandasblog/pandablog/pull/3). The local Studio remains available independently of hosted publishing.

## Appearance

In Studio, open Appearance to select Classic blog, Personal website or Developer portfolio. Automatic layout and Original design preserve existing sites. Four additional CSS presets (Paper, Minimal, Terminal and Editorial) work across all layouts. Optional per-site custom CSS (16 KiB, external resource loading restricted) and footer branding are saved locally and included in static exports. Save and rebuild locally to apply changes. No additional mandatory dependencies or reader-side JavaScript.

## Architecture

```text
Panda Studio / CLI
        |
SQLite revisions and publication outbox
        |
Incremental static publisher
        |
HTML, CSS, feeds, sitemap and optional search
        |
Static hosting / CDN
```

Cloudflare is the proposed production host. The same static output can also be served independently of Cloudflare. Public authentication, cloud persistence and deployment automation are still under development.

## Engineering validation

The original foundation had 19 automated tests covering versioned content, draft exclusion, safe Markdown, private imports, withdrawal, resource limits and incremental publication. The consolidated foundation passed GitHub CI in [PR #1](https://github.com/Pandasblog/pandablog/pull/1).

A local synthetic benchmark with 200 blogs and 10,000 articles generated 11,006 files:

| Measurement | Result |
| --- | ---: |
| Full publication | 4.53 s |
| Unchanged publication | 1.02 s |
| Publication after editing one article | 1.65 s |
| Files rewritten | 6 |
| Files reused | 11,000 |

All 200 test article requests succeeded after deleting the synthetic source database. These are local measurements, not production latency guarantees or comparisons against other blogging platforms.

## Try Panda locally

Requires Node.js 24+ and a POSIX-compatible environment (Linux, macOS or WSL).

```sh
git clone https://github.com/Pandasblog/pandablog.git
cd pandablog
npm ci --ignore-scripts
npm test
PANDA_ORIGIN=https://pandablog-6ed.pages.dev PANDA_BRAND_ORIGIN=https://pandablog-6ed.pages.dev npm run studio
```

Open http://127.0.0.1:8090. Panda Studio is a private, single-owner local preview. Do not expose the studio or its database to the public internet. Publishing creates local static files, not a hosted blog.

See the [local studio guide](docs/author-studio.md), [publishing foundation](docs/implementation-foundation.md) and [consolidated publishing guide](docs/consolidated-publishing.md) for details and limitations.

## Hosted pilot

The invitation-only hosted control plane and static publication operator are implemented in `hosted/`. The pilot separates author sessions and draft data in a dedicated D1 database from public static assets on a dedicated reader Worker. See [hosted pilot setup and release gates](docs/hosted-pilot.md). Hosted deployment and production sign-in/publication are not yet verified; general signup remains closed. See [independent review decisions](docs/GEMINI-REVIEW-DECISIONS.md).

## Project status

Development preview; not a production blogging service. Public accounts, tenant isolation, cross-device synchronization, hosted media, production deployment and browser-level validation remain outstanding. Backup recovery currently restores latest posts as private drafts, not their full publication history. Image attachments are local-only. Custom domains, navigation ordering, automatic Git publishing, production validation of optional technical Markdown and per-user GitHub App authorization remain outstanding. Do not use the local installation-token integration in a multi-user service.

Panda Blog's original core is source-available under Elastic License 2.0, not OSI-approved open source. External code contributions remain closed pending CLA activation.

- [Product charter](CHARTER.md)
- [Roadmap](ROADMAP.md)
- [Research](RESEARCH.md)
- [Licensing](LICENSING.md)
- [Contributing](CONTRIBUTING.md)
- [Provenance](PROVENANCE.md)

## Acknowledgements

Panda is inspired by Bear Blog, Pika, Obsidian, Hugo, Astro, Eleventy, WriteFreely, Mataroa, Publii, Blot and Pagefind. The current publishing foundation is independently implemented; historical MIT-licensed Bear Blog reference material and notices are documented in [PROVENANCE.md](PROVENANCE.md). Panda is not affiliated with or endorsed by Bear Blog.

[Feed the Panda](https://buymeacoffee.com/pandablog), if you would like to help support infrastructure costs.

## Optional technical rendering (experimental)

Core installation still requires only Markdown-it. For local experiments, install optional packages with `npm install --no-save --package-lock=false shiki katex markdown-it-dollarmath`. Restart Studio and republish. Math delimiters are parsed by markdown-it-dollarmath rather than custom Panda rules. Supported code fences use Shiki; inline dollar math, standalone double-dollar blocks and math fences use KaTeX MathML. Unsupported or invalid input remains readable as Markdown or code. No reader-side JavaScript is required. MathML uses browser-native rendering rather than KaTeX fonts.

Mermaid fences can be rendered as static images on a trusted local machine by installing `@mermaid-js/mermaid-cli` separately and setting `PANDA_MERMAID_CLI` to the absolute executable path. Do not enable this process adapter for untrusted hosted tenants. Without it, diagrams remain readable code fences. Hosted Mermaid requires isolated rendering infrastructure and resource controls. Optional package versions are not locked by the core lockfile; these integrations are experimental and require separate validation before release. Future renderers belong in the controlled technical adapter module, not a user-executable plugin marketplace.
