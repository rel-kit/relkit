---
"@relkit/postgres": minor
---

Labs: the entry takes `replicas`, a list of connection strings or bindings resolved at startup, and `replicaWaitMs`, how long a read function waits for a replica to replay the caller's last write (0 to 5000 ms). See `/docs/modules/database/read-replicas`.
