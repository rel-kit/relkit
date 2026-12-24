/** Tells everybody in an audience that a road is closed. */
import { defineNotification } from "relkit/notifications";
import { z } from "zod";

const TITLES: Readonly<Record<string, string>> = { en: "Road closed", ar: "الطريق مغلق" };

// #region descriptor
export const roadClosed = defineNotification({
  broadcast: true,
  input: z.object({ road: z.string() }),
  content: ({ road }, { locale }) => ({ title: TITLES[locale] ?? "Road closed", body: road }),
});
// #endregion descriptor
