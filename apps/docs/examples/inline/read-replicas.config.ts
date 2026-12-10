/** A Postgres primary with one read replica. */
import { defineApp, defineEnv, env as binding } from "relkit/config";
import { postgres } from "@relkit/postgres";

export default defineApp({
  env: defineEnv({}),
  database: {
    default: postgres({
      replicas: [binding.secret("MAIN_REPLICA_URL")],
      replicaWaitMs: 50,
    }),
  },
});
