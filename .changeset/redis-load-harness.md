---
"@relkit/redis": patch
---

Adds a two-instance load harness for the Redis providers in the repository (`tests/load`, not published). It measures realtime appends at several levels of partitions, retained events and appends per second, and takes a workload module so agent state can be measured the same way.
