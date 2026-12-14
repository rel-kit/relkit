/** Declares the announcements service boundary without acquiring native clients. */
import { defineService } from "relkit/services";

export const announcements = defineService({
  functions: ["announcements.getAnnouncements", "announcements.postAnnouncement"],
});
