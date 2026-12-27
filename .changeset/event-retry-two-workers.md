---
"relkit": patch
---

Fixed: with the local provider, two workers that picked up the same event retry stopped event delivery and publishing until a restart, with `Job … is not delayed`.
