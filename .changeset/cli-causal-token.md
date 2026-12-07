---
"@relkit/cli": minor
---

The generated server carries the causal token of read replicas (Labs): it reads the `relkit-causal-token` header or the `relkit_causal` cookie of a request, passes a function's `database: "read"` and `consistency` to its database sessions, and returns the new token on a response whose request committed a write.
