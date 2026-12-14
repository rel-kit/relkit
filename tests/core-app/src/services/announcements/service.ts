/** Exposes the realtime publication. */
import { defineService } from "relkit/services";

export const announcements = defineService({ functions: ["announcements.announce"] });
