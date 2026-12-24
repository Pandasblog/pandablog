# Developer websites

Create a blog in the local Panda Studio with your name and a short professional bio. Create standalone pages (kind: page) for Projects, About, Uses, Now, Resume or Changelog. Publish only the sections you want visible. Published pages appear in alphabetical navigation on every public page; withdrawing a page removes it on the next publication. Existing article-only blogs retain their layout.

For Projects, use Markdown headings, descriptions, technology lists and HTTPS repository/demo links. These pages are included in static and Markdown exports using the existing publishing pipeline. No GitHub account, extra dependency or public JavaScript is needed.

Example Projects page:

    ## My project
    A lightweight tool for developers.
    **Stack:** JavaScript, SQLite
    [Repository](https://github.com/example/project) · [Demo](https://example.com)

## Further adoption work (not implemented)

- Optional structured project cards and explicit navigation ordering.
- Optional Git-based publishing, with explicit authorization and draft review.
- Further technical Markdown enhancements, accessible code highlighting and copy controls.
- Custom domains, public accounts, tenant isolation and hosted publishing remain production gates.

Keep static exports portable and ordinary public pages free of mandatory JavaScript. Do not expose the local Studio to the internet.

## Public GitHub import

Run `node src/github-projects.mjs OWNER REPO1 REPO2` from the repository root. This creates a new private projects.md file (never overwrites an existing file). Import it in Studio and review before publishing. Requests are limited to explicitly selected public repositories; no token is required. Stars are snapshots, not live counters.

## Git-backed local authoring

Keep Markdown files in a Git repository, clone it locally, and use Panda's existing Markdown import workflow. Imported content is private until explicitly published. Export updated Markdown back to the checkout and commit it using Git. This is a manual workflow, not automated sync; existing slugs are not overwritten by bulk draft import. Hosted webhooks and authenticated automatic updates are still pending.

Task list markers now render as static checked/unchecked symbols. No additional runtime dependency is introduced.

## Personal-first homepage

Use Personal homepage in Studio, or publish a standalone Markdown page with slug home. Its title and body replace the article-first homepage. Articles remain available in a separate Blog collection linked in navigation only when published articles exist. Other published pages remain optional navigation links. Withdraw the home page to restore the classic homepage. The home slug convention avoids a schema migration; an existing published standalone page with this slug will adopt the personal layout. The original /home/ URL remains accessible with a canonical link to the root. This uses the shared static page renderer, not arbitrary executable templates.
