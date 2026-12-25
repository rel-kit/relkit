---
"@relkit/cli": patch
---

`relkit add` without `--service` offers and picks only the services that the application owns. It also counted the ones it mounts with `import`, so an application with one service of its own was asked which one to use.
