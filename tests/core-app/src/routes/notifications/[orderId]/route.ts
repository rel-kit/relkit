/** Reads one notification. */
import { defineRoute } from "relkit/routes";
import notifications from "@app/services/notifications/service.js";

export const GET = defineRoute({ target: notifications.getNotification });
