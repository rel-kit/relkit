---
"@relkit/cli": minor
---

`relkit rename <kind> <old> <new>` renames a descriptor's file or `id`, its export, imports, service lists and maps, an event's `event` field and handle paths. It previews by default; `--write` applies the edits under a migration record and restores every file when one fails. Renaming a task, job, event, event function, cache, bucket, channel or error needs `--accept-identity-change`, since data or routing is keyed by its stored ID. `relkit check` warns `RELKIT_IDENTITY_MOVED` when such a descriptor without `id` was renamed by hand since the last check on the machine.
