/** Exposes what the event consumer recorded. */
import { defineService } from "relkit/services";

export const notifications = defineService({ functions: ["notifications.get"] });
