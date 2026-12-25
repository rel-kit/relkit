/** The options of the notifications service with no generated registry: none is required. */
import { defineNotificationsService, type NotificationsExport } from "relkit/notifications";
import type { StandardSchemaV1 } from "relkit/schema";
import type { ImportedMemberOf } from "relkit/services";

defineNotificationsService();

const service = defineNotificationsService({
  defaultLocale: "en",
  locales: ["en", "ar"],
  inbox: { live: false, retention: "90 days" },
  devices: { staleAfter: "30 days" },
  // Without an auth service in a registry, a session is unknown.
  userId: (session) => String(session),
  // No registry declares entries here, so any name is accepted.
  database: "anything",
});
const kind: "service" = service.kind;
void kind;

// @ts-expect-error the user's ID is a string
defineNotificationsService({ userId: () => 42 });

// @ts-expect-error the ID is read from the session alone, not from a promise
defineNotificationsService({ userId: async () => "ada" });

// @ts-expect-error a retention is a duration, such as "90 days"
defineNotificationsService({ inbox: { retention: "three months" } });

// @ts-expect-error locales is a list
defineNotificationsService({ locales: "en" });

// @ts-expect-error the live channel is on or off
defineNotificationsService({ inbox: { live: "polling" } });

// @ts-expect-error an unknown option is an error on its key
defineNotificationsService({ retention: "90 days" });

/** The input of a function of the service, as the generated registry types it. */
type Input<Word extends string> = StandardSchemaV1.InferInput<
  Extract<
    ImportedMemberOf<NotificationsExport, `function:${Word}`>,
    { readonly input: StandardSchemaV1 }
  >["input"]
>;

const page: Input<"listInbox"> = { filter: "unread", limit: 20 };
const named: Input<"markRead"> = { ids: ["7f1c2b7e-6f1d-4f0a-9d0f-0c5b1c1f2a3b"] };
const all: Input<"markRead"> = { all: true };
const choice: Input<"setPreference"> = {
  notification: "orders.orderShipped",
  channel: "push",
  enabled: false,
};
void [page, named, all, choice];

// @ts-expect-error a channel is the inbox or push
const channel: Input<"setPreference">["channel"] = "email";
// @ts-expect-error all is true or left out
const some: Input<"markRead"> = { all: false };
void [channel, some];
