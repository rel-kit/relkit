/**
 * Stores a send for each user it names, or once for the audience of a broadcast (design D6 and
 * D22): a row, and a delivery for each push. Only the
 * client a handler sends with calls it: it takes the users from its input, so the service does not
 * list it, and no route may reach it.
 */
import { defineServiceFunction } from "./define-service-function.js";
import { s } from "../../schema/index.js";
import type { NotificationReceipt } from "../client.types.js";
import { wakePushWorker } from "../push-wake.js";
import { refusalOf } from "../runtime-errors.js";
import { acceptInput, type SentAudience } from "./accept-input.js";
import { planBroadcast } from "./broadcast-plan.js";
import { notificationNamed } from "./choices.js";
import { changesInbox, databaseOf, propsOf, type ServiceTables } from "./context.js";
import { mountSettingsOf } from "../../services/import-context.js";
import { sendCreated } from "./live-inbox.js";
import { storePushes } from "./push-plan.js";
import {
  planSend,
  type AcceptedSend,
  type PlannedRecipient,
  type SendPlan,
  type SendSetup,
} from "./send-plan.js";
import { storeItems, type StoredItem } from "./store-items.js";

const receipt = s.object({
  id: s.string(),
  duplicate: s.boolean(),
  channels: s.object({
    inbox: s.union([s.literal("stored"), s.literal("off")]),
    push: s.union([s.literal("queued"), s.literal("off"), s.literal("noDevice")]),
  }),
});
const refusal = s.object({
  name: s.string(),
  code: s.string(),
  message: s.string(),
  fix: s.string(),
});

export const accept = defineServiceFunction({
  description: "Stores a notification for each of its users.",
  input: acceptInput,
  output: s.union([s.array(receipt), s.object({ refused: refusal })]),
  dependencies: changesInbox,
  handler: async (send, context) => {
    const notification = notificationNamed(send.notification);
    const now = context.time.now();
    const settings = mountSettingsOf(context);
    const answer = await databaseOf(context).transaction(async (database) => {
      const plan = await planOf(database, send, {
        notification,
        props: propsOf(context),
        settings,
      }).catch((cause: unknown) => ({ refused: refusalOf(cause) }));
      if ("refused" in plan) return plan;

      const items = await storeItems(database, {
        notification: send.notification,
        recipients: plan.recipients,
        idempotencyKey: send.idempotencyKey,
        now,
      });
      const created = items.filter((item) => !item.duplicate);
      const due = await storePushes(database, plan.pushes, notification, created, now);
      return { due, items: items.map((item, index) => ({ ...plan.recipients[index]!, ...item })) };
    });
    if ("refused" in answer) return answer;

    if (answer.due) wakePushWorker(settings);

    await sendCreated(
      context,
      answer.items.flatMap((item) => createdEvent(send.notification, item)),
    );
    return answer.items.map(receiptOf);
  },
});

/** An async function, so that what either plan throws is the refusal of the send. */
async function planOf(
  database: ServiceTables,
  send: AcceptedSend,
  setup: SendSetup,
): Promise<SendPlan> {
  return send.audience === undefined
    ? planSend(database, send, setup)
    : planBroadcast(send, send.audience as SentAudience, setup);
}

type SentItem = PlannedRecipient & StoredItem;

/** What an open inbox shows at once; nothing for a row it does not list or has already. */
function createdEvent(notification: string, item: SentItem) {
  const { id, userId, inbox, duplicate, content } = item;
  if (!inbox || duplicate) return [];
  const { title, body = null, url = null } = content;
  return [{ userId, event: { id, notification, title, body, url } }];
}

function receiptOf({ id, duplicate, inbox, push }: SentItem): NotificationReceipt {
  return { id, duplicate, channels: { inbox: inbox ? "stored" : "off", push } };
}
