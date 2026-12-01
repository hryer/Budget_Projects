# Budget_Projects
Budget App using Vanilla JS - ES5 Implementation 

This project is made for js es5 implemantation exam and this is my logic or my answer

## Run with Docker / Demo

Live demo: https://madlabs.tech/demo/budget_projects/

It is a static page (no backend, nothing is stored; a reload starts empty).
Click **Load sample data** under the input bar to fill it with example entries.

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
