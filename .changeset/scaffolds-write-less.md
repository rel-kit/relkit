---
"@relkit/cli": patch
---

Fixed: `relkit add` writes an `id` only where the export name cannot give it, with a comment that says why. An event function has no `id` and a job has no `name` any more; their stored IDs and names are the same as before. `relkit add constants` writes a plain key and how a handler reads it. `relkit add event` leaves the registry entry to `relkit check`. [Names and IDs](https://relkit.dev/docs/build/services/naming-and-discovery#names-and-ids)
