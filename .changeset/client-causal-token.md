---
"@relkit/client": minor
---

Labs: the client keeps the latest `relkit-causal-token` response header and sends it on its next requests, so a read function after the client's own write reads it, even from a lagging replica.
