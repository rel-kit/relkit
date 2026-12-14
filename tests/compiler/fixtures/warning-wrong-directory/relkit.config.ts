import { defineApp, defineEnv, envVar } from "relkit";

const env = defineEnv({ SERVICE_PORT: envVar.port().default(3000) });
export default defineApp({ id: "warning-directory-app", env });
