/**
 * The application's side of the Inspector's Notifications page (Labs, design D16), which a RelKit
 * server passes to the bridge. A preview is written by the code that writes a send, and stores
 * nothing. A test send is a handler's send, with the user's choices and devices.
 */
import type { MaybePromise } from "relkit/contracts";
import { createNotificationDependencyClient } from "../engine/notification-dependency.js";
import { tablesOf } from "../engine/notifications-connections.js";
import type { NotificationsWorkerHost } from "../engine/notifications-worker.js";
import { descriptorsOfKind } from "../invocation/descriptor-names.js";
import { getDescriptorIdentity } from "../invocation/identity-resolve.js";
import type { RenderedNotification } from "../notifications/client-content.js";
import type { NotificationReceipt } from "../notifications/client.types.js";
import { pushEntriesOf, pushEntryFor, pushesStayLocal } from "../notifications/configured-push.js";
import type { NotificationDescriptorAny } from "../notifications/define-notification.types.js";
import { CHANNELS, usesChannel } from "../notifications/service/choices.js";
import type { NotificationsProps } from "../notifications/service/options.js";
import { pushMessagesOf } from "../notifications/service/push-messages.js";
import { textsOf } from "../notifications/service/send-texts.js";
import type { LocalPushOutbox } from "../providers-local/push/outbox.types.js";
import { SchemaValidationError, validate } from "../schema/index.js";
import { builtInAmong } from "../services/import-env.js";
import type {
  InspectorNotificationActionService,
  InspectorNotificationPush,
  InspectorNotificationText,
} from "./notification-actions.types.js";
import { shownAudience } from "./notification-audience.js";
import { latestDeliveries } from "./notification-deliveries.js";
import { safeJson } from "./shared.js";

/** What a server supplies to {@link createInspectorNotificationActions}.
 * @example const options: Pick<InspectorNotificationActionsOptions, "outbox"> = { outbox: () => undefined };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface InspectorNotificationActionsOptions {
  /** The bound descriptors of the application, which hold the mounted service. */
  readonly descriptors: Iterable<unknown>;
  /** The open databases; undefined until the migrations have run. */
  readonly databases: () => MaybePromise<NotificationsWorkerHost["databases"] | undefined>;
  /** Calls a function of the application by its stored ID, as the application itself. */
  readonly invoke: (functionId: string, input: unknown) => Promise<unknown>;
  /** The local outbox; undefined where pushes go to the providers. */
  readonly outbox: () => MaybePromise<LocalPushOutbox | undefined>;
}

const NO_OUTBOX =
  "Pushes go to their provider here: only relkit dev without --send-push keeps them in the local outbox.";
const NO_DATABASE =
  "The database is not ready: apply the pending migrations with relkit db migrate.";

/**
 * Creates the notification authority of the bridge.
 * @param options - The application's descriptors, databases, functions and outbox.
 * @returns The service; undefined for an application without the notifications service.
 * @example const notifications = createInspectorNotificationActions({ descriptors, databases, invoke, outbox });
 * @experimental Notifications are Labs and can change in any release.
 */
export function createInspectorNotificationActions({
  descriptors,
  databases,
  invoke,
  outbox,
}: InspectorNotificationActionsOptions): InspectorNotificationActionService | undefined {
  const state = builtInAmong(descriptors);
  if (state === undefined) return undefined;
  const { settings } = state;
  const props = state.props as unknown as NotificationsProps;

  return Object.freeze<InspectorNotificationActionService>({
    describe: (id) => {
      const [, notification] = found(id) ?? [];
      if (notification === undefined) return undefined;
      const { broadcast, urgency, preference = "optOut", sensitiveFields = [] } = notification;
      return {
        id,
        broadcast,
        channels: CHANNELS.filter((channel) => usesChannel(notification, channel)),
        preference,
        urgency,
        sensitiveFields,
        locales: props.locales,
        defaultLocale: props.defaultLocale,
        push: pushOf(notification, settings),
      };
    },
    preview: async ({ notificationId, input: given, locale = props.defaultLocale }) => {
      const [name, notification] = required(notificationId);
      const checked = await validate(notification.input, given as never);
      if (checked.issues !== undefined) throw new SchemaValidationError(checked.issues);

      const input: unknown = checked.value;
      const texts = textsOf({ name, notification, input, locale, written: {} });
      const { inbox, push } = notification.channels;
      if (push === undefined)
        return { locale, inbox: inbox ? textOf(texts("inbox", locale)) : null, push: null };
      const entry = pushEntryFor(settings, push);
      const maxBytes = notification.broadcast ? entry?.behavior.audiences?.maxBytes : undefined;
      const source = { name, notification, input, locale, texts, entry, props, maxBytes };
      const { own } = pushMessagesOf(source);
      // A send without a language writes them all for such an entry, so one that cannot leave is
      // refused here too.
      if (entry?.behavior.languages === true) pushMessagesOf({ ...source, locale: undefined });
      return {
        locale,
        inbox: inbox ? textOf(texts("inbox", locale)) : null,
        push: {
          ...textOf(own),
          urgency: own.urgency,
          collapseKey: own.collapseKey ?? null,
          provider: own.provider === undefined ? null : safeJson(own.provider),
        },
      };
    },
    send: async ({ notificationId, input, locale, userId, idempotencyKey }) => {
      const [name, notification] = required(notificationId);
      const client = createNotificationDependencyClient(
        name,
        { invoke },
        {
          ownerId: notificationId,
          dependencies: { notifications: { [name]: notification } },
        },
      );
      const receipt = (await client.send({
        to: userId,
        input,
        idempotencyKey,
        ...(locale === undefined ? {} : { locale }),
      })) as NotificationReceipt;
      return { id: receipt.id, ...receipt.channels };
    },
    outbox: async () => {
      const kept = await outbox();
      if (kept === undefined) return { available: false, reason: NO_OUTBOX, pushes: [] };
      const pushes = (await kept.sent()).map(({ audience, provider, ...push }) => ({
        ...push,
        audience:
          audience === null ? null : shownAudience(audience, pushEntriesOf(settings), push.entry),
        ...(provider === undefined ? {} : { provider: safeJson(provider) }),
      }));
      return { available: true, pushes };
    },
    deliveries: async ({ notificationId, limit }) => {
      const open = await databases();
      if (open === undefined) return { available: false, reason: NO_DATABASE, deliveries: [] };
      const name = notificationId === undefined ? undefined : found(notificationId)?.[0];
      if (notificationId !== undefined && name === undefined)
        return { available: true, deliveries: [] };
      const asked = { limit, ...(name === undefined ? {} : { notificationId: name }) };
      return {
        available: true,
        deliveries: await latestDeliveries(tablesOf(state, open), pushEntriesOf(settings), asked),
      };
    },
  });
}

type Named = readonly [name: string, notification: NotificationDescriptorAny];

/** A notification by its ID in the graph, with the name its rows are stored under. */
function found(id: string): Named | undefined {
  return (descriptorsOfKind("notification") as readonly Named[]).find(
    ([, notification]) => getDescriptorIdentity(notification as never) === id,
  );
}

function required(id: string): Named {
  const named = found(id);
  if (named !== undefined) return named;
  throw Object.assign(new Error(`Notification ${id} is not declared.`), {
    code: "RELKIT_INSPECTOR_ACTION_NOT_FOUND",
  });
}

function pushOf(
  { channels: { push } }: NotificationDescriptorAny,
  settings: object | undefined,
): InspectorNotificationPush | null {
  if (push === undefined) return null;
  const entry = pushEntryFor(settings, push);
  const sent = entry === undefined ? "none" : "entry";
  return {
    destination: pushesStayLocal(settings) ? "outbox" : sent,
    entry: entry?.key ?? null,
    adapter: entry?.adapter ?? null,
    after: push.after ?? null,
    unless: push.unless ?? null,
    ttl: push.ttl,
  };
}

function textOf(text: RenderedNotification): InspectorNotificationText {
  const { title, body = null, url = null, imageUrl = null, data = {} } = text;
  return { title, body, url, imageUrl, data };
}
