---
"@relkit/cli": patch
---

`relkit add` no longer stops with `RELKIT_ADD_UNSUPPORTED_SOURCE_SHAPE` in a project where one file declares two descriptors of the same kind, such as two agents. Labs: at a terminal, `relkit add service --from` now asks about the routes before the middleware. A suggested middleware under the package's own route path moves to the prefix the routes were written under, whether it came from `--routes`, the answer at the terminal or another prefix picked after a conflict, so the middleware and the route it guards stay together: `--routes /pay` mounts it at `/pay/webhook`.
