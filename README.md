# Budget_Projects
Budget App using Vanilla JS - ES5 Implementation 

This project is made for js es5 implemantation exam and this is my logic or my answer

## Run with Docker / Demo

Live demo: https://madlabs.tech/demo/budget_projects/

It is a static page (no backend, nothing is stored; a reload starts empty).
Click **Load sample data** under the entry form to fill it with example entries.
There is no login, no admin panel and no server-side storage: the whole app is
`index.html`, `app.js` and `style.css`, plus self-hosted fonts in `fonts/`
(Manrope and Fraunces, SIL Open Font License) and an SVG favicon.

```sh
docker build -t budget-projects-web .
docker run --rm -p 8080:8080 --read-only --tmpfs /tmp --cap-drop ALL \
  --security-opt no-new-privileges budget-projects-web
# open http://localhost:8080/  (health check: /healthz)
```

The image is Caddy serving the files on port 8080 as an unprivileged user.
All asset URLs are relative, so the page works under any path prefix.
CI (`.github/workflows/build.yml`) publishes
`ghcr.io/hryer/budget-projects-web:<sha>` and `:main` on every push to `master`.

## End-to-end tests

The Playwright suite in `tests/e2e/` runs against the Docker image (CI runs it on
every pull request, see `.github/workflows/e2e.yml`):

```sh
npm ci
npx playwright install chromium          # once
docker build -t budget-projects-web .
docker run -d --rm --name budgety -p 127.0.0.1:8080:8080 budget-projects-web
BASE_URL=http://127.0.0.1:8080/ npx playwright test
docker stop budgety
```

It covers page health (no console errors or failed requests, all assets 200,
`/healthz`), every flow (add income/expense, validation errors, sample data,
delete, deficit, escaping, the daily allowance and spent/left split, the live
"available after this entry" preview, share-of-income bars), keyboard behaviour, a mobile pass at 360/390 px with
no horizontal overflow, and a run behind a `/demo/budget_projects/`
prefix-stripping proxy like the live edge.

`tests/e2e/screenshots.spec.js` captures full-page screenshots of every state at
desktop and mobile size; it is skipped unless `SHOTS_DIR` is set:

```sh
SHOTS_DIR=./shots BASE_URL=http://127.0.0.1:8080/ npx playwright test tests/e2e/screenshots.spec.js
```
