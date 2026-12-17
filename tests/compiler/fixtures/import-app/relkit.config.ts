import { redis } from "@relkit/redis";
import { defineApp, defineEnv } from "relkit/config";

export default defineApp({ id: "import-app", env: defineEnv({}), cache: { default: redis() } });
