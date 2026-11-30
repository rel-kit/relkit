---
"@relkit/client": patch
---

Tests now cover what the realtime specification requires of the React hooks: their types follow the generated channel registry, and a change of identity aborts a subscription and ignores the frames still sent for the previous identity.
