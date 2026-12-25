import {
  ProviderBindingResolutionError,
  type RuntimeProviderContext,
  type RuntimeProviderIntegration,
} from "relkit/provider";
import { fcmProvider } from "./fcm.js";
import { PRIVATE_KEY_RULE, readPrivateKey } from "./private-key.js";

export { createFcmProvider, type FcmProviderOptions } from "./fcm.js";

/**
 * What the server loads for an entry of `fcm()`.
 * @example console.log(runtimeIntegration.integrationId); // fcm
 * @experimental Notifications are Labs and can change in any release.
 */
export const runtimeIntegration = Object.freeze({
  kind: "runtime-integration",
  integrationId: "fcm",
  registrations: Object.freeze([
    {
      capability: "push",
      adapterId: "fcm",
      protocolVersion: 1,
      create: async (context: RuntimeProviderContext) => {
        const { timeout, validateOnly, groupPrefix } = context.connection;
        const projectId = text(context, "projectId");
        const clientEmail = text(context, "clientEmail");
        const key = await readPrivateKey(text(context, "privateKey"));
        if (key === undefined) throw unusable(context, "privateKey", PRIVATE_KEY_RULE);
        return {
          value: fcmProvider(
            {
              projectId,
              clientEmail,
              validateOnly: validateOnly === true,
              ...(typeof timeout === "number" ? { timeout } : {}),
              ...(typeof groupPrefix === "string" ? { groupPrefix } : {}),
            },
            key,
          ),
        };
      },
    },
  ]),
}) satisfies RuntimeProviderIntegration<"fcm">;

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
