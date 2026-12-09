/** Requires a signed-in caller on the MCP endpoint. */
import { defineApp, defineEnv } from "relkit/config";

export default defineApp({ env: defineEnv({}), server: { mcp: { auth: "required" } } });
