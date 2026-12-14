---
"@relkit/cli": minor
---

`relkit check` reports an entry key, a channel event key and a schedule ID with `-`, `_` or `.` as `RELKIT_ID_FORMAT`, at the level of `check.idFormat`. Each keeps working. Rule `event-keys` renames an event key to camelCase only with `--accept-identity-change`, in the channel, every `trigger` and every `useChannel` handler. [Migration](https://relkit.dev/guides/upgrade/relkit-1-3#event-keys)
