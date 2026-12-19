# Initial static baseline inventory (2026-12-19)

Locally retrieved exact revision 3a5d9d4971987222128a325d857eb9f9fd8d37c0 and verified tree de429a8b3845de21135bc79c93c88ed10e933c15. 1,219 tracked files; 1,033 are in staticfiles (likely generated/vendor assets, evaluate before cleanup). Python 3.13 is declared; requirements pin Django 5.1.6, django-allauth 0.57.0, mistune 3.0.1, Pillow 10.4.0, requests 2.27.1 and other packages. Audit support/security and licences, do not assume these are currently supported. No conventionally named Python test files located by path scan; build automated coverage. No application code executed, no security scan or runtime verification yet. GeoLite2-Country.mmdb is a 5.7 MB separately licensed database candidate; review redistribution conditions. Vendored admin assets have their own licence files. Validate dependencies and secrets before execution or release.

## Exact source transfer

Initial import action run 50465296800 failed; job log endpoint returned BlobNotFound. Direct private git authentication is unavailable in the execution environment and GitHub refuses cross-repository refs without importing the objects. Do not claim source is remote until verified. The owner can run the following in an authenticated local Git shell (PowerShell supported, Git Credential Manager or gh authentication):

```powershell
git clone https://github.com/aalsiyodha/pandablog.git
cd pandablog
git fetch --no-tags https://github.com/HermanMartinus/bearblog.git 3a5d9d4971987222128a325d857eb9f9fd8d37c0
git rev-parse FETCH_HEAD
git rev-parse 'FETCH_HEAD^{tree}'
git push origin '3a5d9d4971987222128a325d857eb9f9fd8d37c0:refs/heads/upstream/mit-baseline'
````

Confirm both printed hashes exactly match above before pushing. This imports only historical ancestry and leaves main unchanged. Do not use a shallow fetch for the push. After the branch is verified, prepare a reviewed development import that preserves project documents and isolates or removes assets not cleared for redistribution. No public release without owner approval and audit.
