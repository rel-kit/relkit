---
"relkit": minor
---

The realtime subscribe and presence endpoints answer a limit with a typed status, as the agent endpoints do: `REALTIME_PROVIDER_OVERLOADED` with 503 when the application or provider capacity is full, and `REALTIME_PRINCIPAL_OVERLOADED` with 429 when a provider reports a limit for one principal. Both were internal errors (500) before. A publication that exceeds a limit still rejects `trigger()` with an error whose `code` names the limit.
