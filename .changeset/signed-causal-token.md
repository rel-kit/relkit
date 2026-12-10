---
"relkit": minor
"@relkit/cli": patch
---

Breaking: the causal token of read replicas is signed. Its format is `v1.<payload>.<signature>`, an HMAC-SHA256 with the key of `RELKIT_CAUSAL_SECRET`; a token with a bad signature, another version or an unreadable payload counts as no token, so nobody can send a position no replica reaches and move their reads to the primary. In production an entry with `replicas` does not open without `RELKIT_CAUSAL_SECRET` (`RELKIT_DB_CAUSAL_SECRET`); development needs none. To rotate the key, move the old value to `RELKIT_CAUSAL_SECRET_PREVIOUS`. Tokens issued by `0.13` are ignored after the upgrade, and the generated client needs no change. Before: `relkit-causal-token: v1.eyJkZWZhdWx0IjoiMC8xIn0` After: `relkit-causal-token: v1.eyJkZWZhdWx0IjoiMC8xIn0.<signature>`
