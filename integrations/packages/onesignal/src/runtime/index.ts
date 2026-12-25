import {
  ProviderBindingResolutionError,
  type RuntimeProviderContext,
  type RuntimeProviderIntegration,
} from "relkit/provider";
import { APP_ID } from "../app-id.js";
import { IDENTITY_KEY_RULE, readIdentityKey } from "./identity-key.js";
import { oneSignalProvider } from "./onesignal.js";

export { createOneSignalProvider, type OneSignalProviderOptions } from "./onesignal.js";

/**
 * What the server loads for an entry of `onesignal()`.
 * @example console.log(runtimeIntegration.integrationId); // onesignal
 * @experimental Notifications are Labs and can change in any release.
 */
export const runtimeIntegration = Object.freeze({
  kind: "runtime-integration",
  integrationId: "onesignal",
  registrations: Object.freeze([
    {
      capability: "push",
      adapterId: "onesignal",
      protocolVersion: 1,
      create: async (context: RuntimeProviderContext) => {
        const { timeout, groupPrefix } = context.connection;
        const appId = text(context, "appId");
        if (!APP_ID.test(appId)) throw unusable(context, "appId", "is not the UUID of an app");
        const apiKey = text(context, "apiKey");
        const identityKey = await identityKeyOf(context);
        return {
          value: oneSignalProvider(
            {
              appId,
              apiKey,
              ...(typeof timeout === "number" ? { timeout } : {}),
              ...(typeof groupPrefix === "string" ? { groupPrefix } : {}),
            },
            identityKey,
          ),
        };
      },
    },
  ]),
}) satisfies RuntimeProviderIntegration<"onesignal">;

/** The key, or undefined where the entry turned identity off. */
async function identityKeyOf(context: RuntimeProviderContext): Promise<CryptoKey | undefined> {
  if (context.connection.identityKey === false) return undefined;
  const key = await readIdentityKey(text(context, "identityKey"));
  if (key === undefined) throw unusable(context, "identityKey", IDENTITY_KEY_RULE);
  return key;
}

function text(context: RuntimeProviderContext, field: string): string {
  const value = context.connection[field];
  if (typeof value !== "string" || value.trim() === "")
    throw unusable(context, field, "has no text");
  return value.trim();
}

/** The one error whose text startup shows, beside the name of the variable. */
function unusable(
  { bindingId }: RuntimeProviderContext,
  field: string,
  reason: string,
): ProviderBindingResolutionError {
  return new ProviderBindingResolutionError("INVALID_CONNECTION_VALUE", bindingId, field, reason);
}
