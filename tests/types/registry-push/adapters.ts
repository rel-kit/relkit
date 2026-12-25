/** Push adapters that declare different things, as an integration package writes them. */
import { definePushBehavior, type PushExtras } from "relkit/notifications/provider";
import {
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderCapability,
} from "relkit/provider";

interface FullFields {
  readonly thread_id?: string;
  readonly ios_badgeCount?: number;
  /** Fields newer than these types. */
  readonly raw?: Readonly<Record<string, unknown>>;
}

/** Holds the devices itself, declares every ability and types the provider's fields. */
export function fullPush() {
  const adapter = defineProviderAdapter({
    integration: defineIntegrationReference("full-push"),
    capability: defineProviderCapability("push"),
    adapterId: "full-push",
    connectionContract: defineConnectionContract({}),
    connection: {},
    behavior: definePushBehavior({
      targets: "user",
      audiences: { maxBytes: 3000 },
      groups: true,
      languages: true,
      cancel: true,
      forget: true,
      identity: true,
      ownedFields: ["app_id", "filters"],
    }),
  });
  return adapter as typeof adapter & PushExtras<FullFields, { readonly segment: string }>;
}

/** Sends to an audience of the provider's own, and holds no groups. */
export function widePush() {
  return defineProviderAdapter({
    integration: defineIntegrationReference("wide-push"),
    capability: defineProviderCapability("push"),
    adapterId: "wide-push",
    connectionContract: defineConnectionContract({}),
    connection: {},
    behavior: definePushBehavior({ targets: "user", audiences: { maxBytes: 3000 } }),
  });
}

/** Sends to one device and declares nothing else. */
export function plainPush() {
  return defineProviderAdapter({
    integration: defineIntegrationReference("plain-push"),
    capability: defineProviderCapability("push"),
    adapterId: "plain-push",
    connectionContract: defineConnectionContract({}),
    connection: {},
    behavior: definePushBehavior({ targets: "device", addresses: ["token"] }),
  });
}
