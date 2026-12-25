/** Pushes through OneSignal, with the keys in the variables `onesignal()` reads by itself. */
import { onesignal } from "@relkit/onesignal";
import { postgres } from "@relkit/postgres";
import { redis } from "@relkit/redis";
import { defineApp, defineEnv } from "relkit/config";

// #region push
export default defineApp({
  // #endregion push
  id: "shop",
  env: defineEnv({}),
  database: { default: postgres() },
  cache: { default: redis() },
  // #region push
  providers: {
    push: { default: onesignal({ appUrl: "https://shop.example", groupPrefix: "prod_" }) },
  },
});
// #endregion push
