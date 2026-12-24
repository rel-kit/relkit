/**
 * The notifications service RelKit ships, in a folder of another name than the kind's. Its live
 * channel is off, so the application needs no cache.
 */
import { defineNotificationsService } from "relkit/notifications";

export const alerts = defineNotificationsService({ inbox: { live: false } });
