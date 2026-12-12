import type { RuntimeProviderContext, RuntimeProviderIntegration } from "relkit/provider";
import { createUsesendProvider } from "./usesend.js";

export * from "./usesend.js";

/** @experimental Emails are Labs and can change in any release. */
export const runtimeIntegration = Object.freeze({
  kind: "runtime-integration",
  integrationId: "usesend",
  registrations: Object.freeze([
    {
      capability: "email",
      adapterId: "usesend",
      protocolVersion: 1,
      create: ({ connection }: RuntimeProviderContext) => {
        const apiKey = connection.apiKey;
        if (typeof apiKey !== "string" || apiKey.trim() === "")
          throw new TypeError("useSend apiKey is invalid");
        const url = connection.url;
        return {
          value: createUsesendProvider({
            apiKey,
            ...(typeof url === "string" && url !== "" ? { url } : {}),
          }),
        };
      },
    },
  ]),
}) satisfies RuntimeProviderIntegration<"usesend">;
