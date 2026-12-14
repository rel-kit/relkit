/** A Postgres primary with one read replica. */
import { defineApp, defineEnv, envVar } from "relkit/config";
import { postgres } from "@relkit/postgres";

export default defineApp({
  env: defineEnv({}),
  database: {
    default: postgres({
      replicas: [envVar.secret("MAIN_REPLICA_URL")],
      replicaWaitMs: 50,
    }),
  },
});
