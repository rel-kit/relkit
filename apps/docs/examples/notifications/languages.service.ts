/** The notifications service of an application that writes two languages. */
import { defineNotificationsService } from "relkit/notifications";

// #region languages
export const notifications = defineNotificationsService({
  defaultLocale: "en",
  locales: ["en", "ar"],
});
// #endregion languages
