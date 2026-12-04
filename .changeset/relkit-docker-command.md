---
"@relkit/cli": minor
"relkit": minor
---

New `relkit docker` command: writes a `Dockerfile` and `.dockerignore` that build the application's image from source, for Bun or Node (`--runtime`), installed from `bun.lock`, `package-lock.json` or `pnpm-lock.yaml`. The image installs before it copies the source, so a source edit reuses the install layers, and pnpm is pinned to the project's `packageManager` version. A file that differs is kept unless `--force`; a project without exactly one supported lockfile beside its `package.json` stops with `RELKIT_DOCKER_LOCKFILE_REQUIRED`. `relkit build` now also writes `server/start.js`, the start entry the image runs.
