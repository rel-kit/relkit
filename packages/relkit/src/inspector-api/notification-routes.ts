/**
 * The read side of the Notifications page (Labs, design D16): the local outbox, the latest calls to
 * the push providers, and one notification with its form. All are read-only; the two actions are
 * under `/actions`.
 */
import type { Hono } from "hono";
import { API_BASE_PATH, type JsonValue } from "relkit/contracts";
import type {
  InspectorNotificationDeliveries,
  InspectorNotificationDetail,
  InspectorPushOutbox,
} from "./notification-actions.types.js";
import type { Guard } from "./resource-routes.types.js";
import { json, requiredParam } from "./router-utils.js";
import { isRecord } from "./shared.js";

/**
 * Read paths of the notification pages. A notification's ID has a dot, so no name hides one.
 * @experimental Notifications are Labs and can change in any release.
 */
export const NOTIFICATION_READ_PATHS = Object.freeze([
  `${API_BASE_PATH}/runtime/notifications/outbox`,
  `${API_BASE_PATH}/runtime/notifications/deliveries`,
  `${API_BASE_PATH}/runtime/notifications/:id`,
] as const);

const NO_SERVICE =
  "This application has no notifications service: export defineNotificationsService() from a service.ts.";
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

/**
 * Installs the three reads behind the Inspector's authorization guard.
 * @param app - Native router.
 * @param guard - Authorization-before-generation guard.
 */
export function installNotificationReadEndpoints(app: Hono, guard: Guard): void {
  const [outboxPath, deliveriesPath, detailPath] = NOTIFICATION_READ_PATHS;
  app.get(
    outboxPath,
    guard(async (_context, generation) => {
      const outbox: InspectorPushOutbox = (await generation?.actions?.notifications?.outbox()) ?? {
        available: false,
        reason: NO_SERVICE,
        pushes: [],
      };
      return json({ outbox });
    }),
  );
  app.get(
    deliveriesPath,
    guard(async (context, generation) => {
      const limit = Number(context.req.query("limit") ?? DEFAULT_LIMIT);
      if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT)
        return json({ error: "RELKIT_INSPECTOR_QUERY_INVALID" }, 400);
      const notificationId = context.req.query("notification");
      const asked = { limit, ...(notificationId === undefined ? {} : { notificationId }) };
      const deliveries: InspectorNotificationDeliveries =
        (await generation?.actions?.notifications?.deliveries(asked)) ??
        ({ available: false, reason: NO_SERVICE, deliveries: [] } as const);
      return json({ deliveries });
    }),
  );
  app.get(
    detailPath,
    guard(async (context, generation) => {
      const id = requiredParam(context, "id");
      const service = generation?.actions?.notifications;
      if (service === undefined) return json({ error: "RELKIT_INSPECTOR_ACTION_UNSUPPORTED" }, 501);
      const described = await service.describe(id);
      if (described === undefined) return json({ error: "RELKIT_INSPECTOR_NOT_FOUND" }, 404);
      const notification: InspectorNotificationDetail = {
        ...described,
        ...formOf(generation?.graph, id),
      };
      return json({ notification });
    }),
  );
}

/** The input and the examples as the graph has them. The public graph drops a field named like the
 * content of a request, such as `body`, which a notification's form has to show. */
function formOf(
  graph: unknown,
  id: string,
): Pick<InspectorNotificationDetail, "input" | "examples"> {
  const nodes: readonly unknown[] =
    isRecord(graph) && Array.isArray(graph.nodes) ? graph.nodes : [];
  const node = nodes.find(
    (value) => isRecord(value) && value.kind === "notification" && value.id === id,
  );
  const { input = null, examples = [] } = (node ?? {}) as {
    readonly input?: JsonValue;
    readonly examples?: InspectorNotificationDetail["examples"];
  };
  return { input, examples };
}
