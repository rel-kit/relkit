import type { RuntimeProviderContext, RuntimeProviderIntegration } from "relkit/provider";
import { createSesProvider } from "./ses.js";

export * from "./ses.js";
export { signRequest, type SigningCredentials, type SigningRequest } from "./sign.js";

function text(value: unknown, name: string): string {
  if (typeof value !== "string" || value.trim() === "")
    throw new TypeError(`SES ${name} is invalid`);
  return value;
}

/** @experimental Emails are Labs and can change in any release. */
export const runtimeIntegration = Object.freeze({
  kind: "runtime-integration",
  integrationId: "ses",
  registrations: Object.freeze([
    {
      capability: "email",
      adapterId: "ses",
      protocolVersion: 1,
      create: ({ connection }: RuntimeProviderContext) => {
        const token = connection.sessionToken;
        const set = connection.configurationSet;
        return {
          value: createSesProvider({
            region: text(connection.region, "region"),
            credentials: {
              accessKeyId: text(connection.accessKeyId, "accessKeyId"),
              secretAccessKey: text(connection.secretAccessKey, "secretAccessKey"),
              ...(typeof token === "string" && token !== "" ? { sessionToken: token } : {}),
            },
            ...(typeof set === "string" && set !== "" ? { configurationSet: set } : {}),
          }),
        };
      },
    },
  ]),
}) satisfies RuntimeProviderIntegration<"ses">;
