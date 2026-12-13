/**
 * The read side of the Emails page: the local outbox and where a test send of one email goes. Both
 * are read-only; the actions that render and send are under `/actions`. An application with no
 * email authority, or one started outside `relkit dev`, has no outbox and says why.
 */
import { API_BASE_PATH } from "relkit/contracts";
import type { Hono } from "hono";
import { json, requiredParam } from "./router-utils.js";
import type { Guard } from "./resource-routes.types.js";
import type { InspectorOutbox } from "./template-actions.types.js";

/** Read paths of the email pages. */
export const TEMPLATE_READ_PATHS = Object.freeze([
  `${API_BASE_PATH}/runtime/emails/outbox`,
  `${API_BASE_PATH}/runtime/emails/:id/destination`,
] as const);

/** Why an application whose bridge has no email authority has no outbox. */
export const NO_OUTBOX_REASON =
  "This application has no local outbox: only an application run by relkit dev keeps one.";

/**
 * Installs the outbox and test-destination reads behind the Inspector's authorization guard.
 * @param app - Native router.
 * @param guard - Authorization-before-generation guard.
 * @returns No value; routes are installed synchronously.
 */
export function installTemplateReadEndpoints(app: Hono, guard: Guard): void {
  app.get(
    TEMPLATE_READ_PATHS[0],
    guard(async (_context, generation) => {
      const outbox = generation?.actions?.emails?.outbox;
      const value: InspectorOutbox =
        outbox === undefined
          ? { available: false, reason: NO_OUTBOX_REASON, emails: [] }
          : await outbox.call(generation?.actions?.emails);
      return json({ outbox: value });
    }),
  );
  app.get(
    TEMPLATE_READ_PATHS[1],
    guard(async (context, generation) => {
      const service = generation?.actions?.emails;
      const id = requiredParam(context, "id");
      if (service?.destination === undefined)
        return json({ error: "RELKIT_INSPECTOR_ACTION_UNSUPPORTED" }, 501);
      if (service.exists !== undefined && !(await service.exists(id)))
        return json({ error: "RELKIT_INSPECTOR_NOT_FOUND" }, 404);
      const destination = await service.destination(id);
      return json({
        destination: {
          destination: destination.destination,
          entry: destination.entry,
          missing: [...destination.missing],
        },
      });
    }),
  );
}
