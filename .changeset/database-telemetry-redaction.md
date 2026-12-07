---
"relkit": patch
---

`relkit/database` keeps query parameters out of telemetry: statements are recorded as text with `?` placeholders, `development-redacted` mode adds only the parameters' types, a driver error is traced as a bounded `database.<op> failed` message while the handler receives the original error, and MikroORM's `query-params` namespace is never enabled. A synthetic secret passed as a query parameter appears in no span, log record, diagnostic or OTLP payload in either redaction mode.
