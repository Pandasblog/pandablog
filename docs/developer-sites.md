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
- Optional public GitHub repository metadata import with bounded requests and manual selection; no private access by default.
- Optional Git-based publishing, with explicit authorization and draft review.
- Technical Markdown enhancements, accessible code highlighting and copy controls.
- Custom domains, public accounts, tenant isolation and hosted publishing remain production gates.

Keep static exports portable and ordinary public pages free of mandatory JavaScript. Do not expose the local Studio to the internet.
