---
"create-relkit": minor
---

Added: `CREATE_CAPABILITY_TABLE.node` lists the templates a release created and ran on Node, as `CreateNodeCapabilityEvidence` entries with the steps that passed. Creating on Node no longer prints `RELKIT_CREATE_UNTESTED` for a template the release recorded on your Node major version. Existing exports are unchanged.
