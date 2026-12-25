/** The two forms of `providers` (design D24): entries grouped by `ai`, `jobs`, `email` and `push`, typed
 * by the adapters of each capability, and the earlier flat map. Entry names per kind of feature come
 * from both forms; a wrong category and a mixed object are type errors. */
import { type ApplicationConnectionsOf, defineApp, defineEnv } from "relkit/config";
import { defineEmailBehavior, type EmailEntriesOf } from "relkit/emails/provider";
import {
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderBehavior,
  defineProviderCapability,
} from "relkit/provider";
import { inngest } from "@relkit/inngest";
import { postgres } from "@relkit/postgres";

const model = defineProviderAdapter({
  integration: defineIntegrationReference("test-model"),
  capability: defineProviderCapability("model"),
  adapterId: "native-model",
  connectionContract: defineConnectionContract({}),
  connection: {},
  behavior: defineProviderBehavior({ defaultModel: "test-model" }),
});

const mailer = () =>
  defineProviderAdapter({
    integration: defineIntegrationReference("test-mail"),
    capability: defineProviderCapability("email"),
    adapterId: "test-mail",
    connectionContract: defineConnectionContract({}),
    connection: {},
    behavior: defineEmailBehavior({ cancel: true }),
  });

// Three categories: each entry is known by its key within its category.
const grouped = defineApp({
  env: defineEnv({}),
  database: { default: postgres() },
  providers: {
    ai: { smart: model, fast: model },
    jobs: { inngest: inngest() },
    email: { transactional: mailer(), marketing: mailer() },
  },
});
type Grouped = ApplicationConnectionsOf<typeof grouped>;
const models: Grouped["model"][] = ["smart", "fast"];
const jobs: Grouped["job"][] = ["inngest", "default"];
const emails: Grouped["email"][] = ["transactional", "marketing"];
// @ts-expect-error a category is not an entry name
const notAnEntry: Grouped["email"] = "email";
// @ts-expect-error an email entry does not serve agents
const wrongModel: Grouped["model"] = "transactional";
const emailEntries: keyof EmailEntriesOf<typeof grouped> = "marketing";
// @ts-expect-error only email entries are email entries
const wrongEmailEntry: keyof EmailEntriesOf<typeof grouped> = "smart";
void [models, jobs, emails, notAnEntry, wrongModel, emailEntries, wrongEmailEntry];

// The earlier flat map keeps working: `email: mailer()` is an entry, not a category.
const flat = defineApp({ env: defineEnv({}), providers: { default: inngest(), email: mailer() } });
type Flat = ApplicationConnectionsOf<typeof flat>;
const flatEmails: Flat["email"][] = ["email"];
const flatJobs: Flat["job"][] = ["default"];
const flatEmailEntries: keyof EmailEntriesOf<typeof flat> = "email";
void [flatEmails, flatJobs, flatEmailEntries];

// An adapter in the wrong category is one error on that entry.
defineApp({
  env: defineEnv({}),
  providers: {
    // @ts-expect-error inngest() is a job service: it goes in providers.jobs
    email: { main: inngest() },
  },
});

// A key that is not a category.
defineApp({
  env: defineEnv({}),
  providers: {
    // @ts-expect-error mail is not a category of providers
    mail: { main: mailer() },
  },
});

// The two forms in one object.
defineApp({
  env: defineEnv({}),
  providers: {
    // @ts-expect-error providers uses one form
    default: inngest(),
    email: { main: mailer() },
  },
});
