/**
 * Dispatches `notification.preview` and `notification.send` (Labs, design D16) to the application's
 * authority, which validates the input. A test send needs the dialog's confirmation, and there is
 * none of a broadcast, since it would reach the whole audience.
 */
import { Effect } from "effect";
import { observeExecution } from "relkit/contracts/operation";
import { redactNamedFields } from "relkit/observability";
import { InspectorActionError } from "./actions-errors.js";
import { ACTION_REDACTION } from "./actions-projection.js";
import type { InspectorActionRequest, InspectorActionServices } from "./actions.types.js";
import { nativeAttempt, projectionAttempt } from "./native-edge.js";
import { safeJson } from "./shared.js";

/** Actions this module dispatches. */
export const NOTIFICATION_ACTIONS: ReadonlySet<string> = new Set([
  "notification.preview",
  "notification.send",
]);

/** The most characters of a user's ID, as a send takes them. */
const MAX_USER_ID = 255;

/**
 * Previews a notification, or sends it to one user as a test.
 * @param request - Parsed action; `body.input` holds the notification's input.
 * @param actions - The active generation's authorities.
 * @returns The preview, or what became of the send with the input the history keeps.
 */
export const dispatchNotificationActionEffect = Effect.fn("Inspector.dispatchNotificationAction")(
  function* (request: InspectorActionRequest, actions: InspectorActionServices) {
    const service = actions.notifications;
    if (service === undefined) return yield* refuse("RELKIT_INSPECTOR_ACTION_UNSUPPORTED", 501);
    const { targetId: notificationId, idempotencyKey, body } = request;
    const { input, confirmed } = body;
    const isSend = request.action === "notification.send";
    // Refused before anything is read: no confirmation, nothing stored.
    if (isSend && confirmed !== true)
      return yield* refuse("RELKIT_INSPECTOR_NOTIFICATION_SEND_UNCONFIRMED", 428);

    const locale = yield* projectionAttempt(() => localeOf(body["locale"]));
    const notification = yield* nativeAttempt(() => service.describe(notificationId));
    if (notification === undefined) return yield* refuse("RELKIT_INSPECTOR_ACTION_NOT_FOUND", 404);
    const asked = { notificationId, input, ...(locale === undefined ? {} : { locale }) };
    if (!isSend) return { preview: yield* nativeAttempt(() => service.preview(asked)) };

    if (notification.broadcast)
      return yield* refuse("RELKIT_INSPECTOR_NOTIFICATION_BROADCAST", 409);
    const userId = yield* projectionAttempt(() => userIdOf(body["userId"]));
    const { id, inbox, push } = yield* nativeAttempt(() =>
      service.send({ ...asked, userId, idempotencyKey }),
    );
    const recordedInput = safeJson(
      redactNamedFields(input, notification.sensitiveFields),
      ACTION_REDACTION,
    );
    return { sent: { id, inbox, push }, recordedInput };
  },
  (effect) => observeExecution("inspector", "dispatchNotificationAction", effect),
);

const refuse = (code: string, status: number) =>
  Effect.fail(new InspectorActionError(code, status));

const invalid = () => new InspectorActionError("RELKIT_INSPECTOR_ACTION_REQUEST_INVALID", 400);

function localeOf(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value === "string" && value !== "") return value;
  throw invalid();
}

function userIdOf(value: unknown): string {
  if (typeof value === "string" && value !== "" && value.length <= MAX_USER_ID) return value;
  throw invalid();
}
