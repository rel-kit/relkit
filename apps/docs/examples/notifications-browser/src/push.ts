/** The browser half of the Firebase adapter, shared by every component that calls `usePush`. */
// #region push
import { fcmWeb } from "@relkit/fcm/client";
import { firebaseConfig, vapidKey } from "./firebase-config.js";

export const pushClient = fcmWeb({ firebaseConfig, vapidKey });
// #endregion push
