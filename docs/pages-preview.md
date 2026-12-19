# Cloudflare Pages holding page

Deploy only the `public-preview` folder, never the repository root. This is a static development announcement, not the multi-user blogging application. There are no scripts, backend bindings, dependencies, registration forms, analytics or user data.

Cloudflare Pages settings: project name `pandablog` (subject to availability), production branch `main`, framework preset None, build command `exit 0`, output directory `public-preview`, root directory repository root, no environment variables. Restrict automatic preview builds if desired. No paid services are needed for this page. Verify the assigned URL and security headers after deployment.

PR #1 remains the application development milestone. Keep the same project and route migration plan; change build configuration only after the application is production-ready.
