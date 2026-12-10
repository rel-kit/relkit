/** Makes `relkit check` fail on a declared error that nothing throws. */
import { defineApp, defineEnv } from "relkit/config";

export default defineApp({ env: defineEnv({}), check: { unusedErrors: true } });
