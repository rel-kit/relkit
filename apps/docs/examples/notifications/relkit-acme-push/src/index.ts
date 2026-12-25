/** What an application writes under `providers.push`: data alone, which `relkit check` reads. */
// #region adapter
import { definePushBehavior, type PushExtras } from "relkit/notifications/provider";
import {
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderCapability,
  type ProviderAdapter,
  type ProviderConnectionValues,
} from "relkit/provider";

const capability = defineProviderCapability("push");
const behavior = definePushBehavior({
  targets: "device",
  addresses: ["token"],
  audiences: { maxBytes: 3_000 },
  groups: true,
  ownedFields: ["to"],
});

/** Fields of Acme's own request that a notification may set. */
export type AcmeFields = { readonly sound?: string; readonly badge?: number };
/** An audience Acme holds itself. */
export type AcmeAudience = { readonly segment: string };

export type AcmePush = ProviderAdapter<
  typeof capability,
  "acme-push",
  ProviderConnectionValues,
  typeof behavior
> &
  PushExtras<AcmeFields, AcmeAudience>;

export function acmePush({ appUrl }: { readonly appUrl?: string } = {}): AcmePush {
  return defineProviderAdapter({
    integration: defineIntegrationReference("acme-push"),
    capability,
    adapterId: "acme-push",
    connectionContract: defineConnectionContract({
      url: {},
      apiKey: { sensitive: true },
      appUrl: { required: false },
    }),
    connection: appUrl === undefined ? {} : { appUrl },
    variables: {
      url: { name: "ACME_PUSH_URL", type: "string" },
      apiKey: { name: "ACME_PUSH_KEY", type: "secret-string" },
    },
    behavior,
  });
}
// #endregion adapter
