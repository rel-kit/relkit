/** Exposes what the event consumer recorded. */
import { defineService } from "relkit/services";
import getNotification from "./functions/get-notification.function.js";

export default defineService({ functions: { getNotification } });
