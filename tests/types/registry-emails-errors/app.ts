/** An application with a job service and two email entries whose adapters declare different
 * capabilities. */
import { defineApp, defineEnv } from "relkit/config";
import { defineEmailBehavior, type EmailExtras } from "relkit/emails/provider";
import {
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderCapability,
} from "relkit/provider";
import { inngest } from "@relkit/inngest";

function full() {
  const adapter = defineProviderAdapter({
    integration: defineIntegrationReference("full-mail"),
    capability: defineProviderCapability("email"),
    adapterId: "full-mail",
    connectionContract: defineConnectionContract({}),
    connection: {},
    behavior: defineEmailBehavior({
      schedule: true,
      cancel: true,
      status: true,
      idempotency: true,
      batch: { max: 100, attachments: false, schedule: false },
    }),
  });
  return adapter;
}

function plain() {
  const adapter = defineProviderAdapter({
    integration: defineIntegrationReference("plain-mail"),
    capability: defineProviderCapability("email"),
    adapterId: "plain-mail",
    connectionContract: defineConnectionContract({}),
    connection: {},
    behavior: defineEmailBehavior({}),
  });
  return adapter as typeof adapter & EmailExtras<{ readonly configurationSet?: string }>;
}

const app = defineApp({
  env: defineEnv({}),
  providers: { default: inngest(), email: full(), transactional: plain() },
});

export default app;
