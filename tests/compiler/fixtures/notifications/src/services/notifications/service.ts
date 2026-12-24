/** The application's own service, whose folder has the name of the kind. */
import { defineService } from "relkit/services";

export const notifications = defineService({ functions: ["notifications.greet"] });
