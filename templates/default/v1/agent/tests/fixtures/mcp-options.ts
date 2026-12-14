/** Checks mcp-options.ts through the supported public RelKit APIs. */
// #region private-tool
import { defineTool } from "relkit/tools";

export const privateLookup = defineTool({
  id: "hello.privateLookup",
  target: "hello.greet",
  description: "Read a greeting inside this app only",

  sideEffect: "read",
  approval: "never",
  timeoutMs: 2_000,
  mcp: false,
});
// #endregion private-tool

import { defineApp } from "relkit/config";
import { env } from "@app/platform/env.js";

export const mcpDisabled = defineApp({
  env,
  // #region disable-mcp
  server: {
    port: 3000,
    mcp: false,
  },
  // #endregion disable-mcp
});
