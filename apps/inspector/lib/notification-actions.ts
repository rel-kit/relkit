/**
 * The Notifications page's calls to the application's bridge: a preview, a confirmed test send, and
 * the three reads. No answer holds an address or a key.
 */
import type {
  InspectorNotificationDeliveries,
  InspectorNotificationDetail,
  InspectorNotificationPreview,
  InspectorNotificationSent,
  InspectorPushOutbox,
} from "./notification.types";
import { INSPECTOR_API_BASE } from "./api-types";
import type { InspectorApiClient } from "./api";
import type { ActionIdentity } from "./inspector-actions";
import { postAction, type ActionClient } from "./post-action";

type ReadClient = Pick<InspectorApiClient, "request">;

const RUNTIME = `${INSPECTOR_API_BASE}/runtime/notifications`;

const actionPath = (notificationId: string, action: "preview" | "send") =>
  `notifications/${encodeURIComponent(notificationId)}/${action}`;

/** Writes a notification for each of its channels, in a language when one is given; stores nothing. */
export async function previewNotification(
  client: ActionClient,
  identity: ActionIdentity,
  notificationId: string,
  input: unknown,
  locale?: string,
): Promise<InspectorNotificationPreview> {
  const answer = await postAction<{ preview: InspectorNotificationPreview }>(
    client,
    actionPath(notificationId, "preview"),
    identity,
    { input, ...(locale === undefined ? {} : { locale }) },
  );
  return answer.preview;
}

/** What a test send is made of. */
export interface NotificationTest {
  readonly input: unknown;
  readonly userId: string;
  readonly locale?: string;
}

/** Sends a confirmed test to one user, with their choices and devices. A broadcast has none. */
export async function sendTestNotification(
  client: ActionClient,
  identity: ActionIdentity,
  notificationId: string,
  test: NotificationTest & { readonly idempotencyKey: string },
): Promise<InspectorNotificationSent> {
  const answer = await postAction<{ sent: InspectorNotificationSent }>(
    client,
    actionPath(notificationId, "send"),
    identity,
    { ...test, confirmed: true },
  );
  return answer.sent;
}

/** Reads a notification with its whole input schema, its examples and where its push goes. */
export async function notificationDetail(
  client: ReadClient,
  notificationId: string,
): Promise<InspectorNotificationDetail> {
  const answer = await client.request<{ notification: InspectorNotificationDetail }>(
    `${RUNTIME}/${encodeURIComponent(notificationId)}`,
    { cache: "no-store" },
  );
  return answer.notification;
}

/** Reads the local outbox, or why the application keeps none. */
export async function pushOutbox(client: ReadClient): Promise<InspectorPushOutbox> {
  const answer = await client.request<{ outbox: InspectorPushOutbox }>(`${RUNTIME}/outbox`, {
    cache: "no-store",
  });
  return answer.outbox;
}

/** Reads the newest calls to the push providers, of one notification when it is named. */
export async function notificationDeliveries(
  client: ReadClient,
  options: { readonly notificationId?: string; readonly limit?: number } = {},
): Promise<InspectorNotificationDeliveries> {
  const { notificationId, limit = 50 } = options;
  const query = new URLSearchParams({ limit: String(limit) });
  if (notificationId !== undefined) query.set("notification", notificationId);
  const answer = await client.request<{ deliveries: InspectorNotificationDeliveries }>(
    `${RUNTIME}/deliveries?${query}`,
    { cache: "no-store" },
  );
  return answer.deliveries;
}
