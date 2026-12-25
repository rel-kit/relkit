/** An application whose pushes go through an adapter of its own, for relkit.config.ts. */
import { postgres } from "@relkit/postgres";
import { redis } from "@relkit/redis";
import { defineApp, defineEnv } from "relkit/config";
// An application imports the installed package, `relkit-acme-push`.
import { acmePush } from "./relkit-acme-push/src/index.js";

// #region push
export default defineApp({
  // #endregion push
  id: "shop",
  env: defineEnv({}),
  database: { default: postgres() },
  cache: { default: redis() },
  // #region push
  providers: { push: { default: acmePush({ appUrl: "https://shop.example" }) } },
});
// #endregion push
