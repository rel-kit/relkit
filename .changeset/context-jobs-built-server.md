---
"@relkit/cli": patch
---

`context.jobs.<name>.trigger()` works in a built server: the server found a declared job by its graph node id instead of the id the job was declared with, so the call failed with `RELKIT_PROVIDER_FAILURE` on every runtime.
