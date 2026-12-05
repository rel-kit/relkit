---
"relkit": minor
"@relkit/langchain": minor
---

Breaking: features name their entry with one prop, `connection`, and agents name their state store with `state`. Before: `defineCache({ id, profile: "timeline", key, value })`, `defineJob({ name, task, service: "bulk" })`, `defineAgent({ …, stateProfile: "agents" })` After: `defineCache({ id, connection: "timeline", key, value })`, `defineJob({ name, task, connection: "bulk" })`, `defineAgent({ …, state: "agents" })`. `defineGraph` names its store with `connection`. A feature that names none uses the entry `default`, else the only entry; `connection` is typed from the application's entries.
