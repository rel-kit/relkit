import type { RuntimeProviderContext, RuntimeProviderIntegration } from "relkit/provider";
import { createResendProvider } from "./resend.js";

export * from "./resend.js";

/** @experimental Emails are Labs and can change in any release. */
export const runtimeIntegration = Object.freeze({
  kind: "runtime-integration",
  integrationId: "resend",
  registrations: Object.freeze([
    {
      capability: "email",
      adapterId: "resend",
      protocolVersion: 1,
      create: ({ connection }: RuntimeProviderContext) => {
        const apiKey = connection.apiKey;
        if (typeof apiKey !== "string" || apiKey.trim() === "")
          throw new TypeError("Resend apiKey is invalid");
        return { value: createResendProvider({ apiKey }) };
      },
    },
  ]),
}) satisfies RuntimeProviderIntegration<"resend">;
