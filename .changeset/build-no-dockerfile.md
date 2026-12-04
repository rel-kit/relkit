---
"@relkit/cli": minor
---

Breaking: `relkit build` no longer writes `.relkit/build/Dockerfile` or `.relkit/build/.dockerignore`, and the build's `manifest.json` no longer has `containerEntrypoint` or `contextIgnoreFile`. The image is built from the project with the files `relkit docker` writes. Before: `docker build .relkit/build` After: `relkit docker`, then `docker build .`
