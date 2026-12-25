/** Pushes through Firebase, with the credentials in the variables `fcm()` reads by itself. */
import { fcm } from "@relkit/fcm";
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
    push: { default: fcm({ appUrl: "https://shop.example", groupPrefix: "prod_" }) },
  },
});
// #endregion push
