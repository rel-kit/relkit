---
"@relkit/inspector": minor
---

Breaking: the answer of `/_relkit/v1/storage` no longer has `dropped` and `producerDropped`, deprecated since 0.9.1. Read the same counts from `recordsLostBeforeHistory`. Before: `const lost = storage.dropped + storage.producerDropped;` After: `const lost = storage.recordsLostBeforeHistory.byInspectionBuffer + storage.recordsLostBeforeHistory.byApplicationProducer;`
