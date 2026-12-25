/** The browser half of the OneSignal adapter, for an application that sends through OneSignal. */
// #region push
import { oneSignalWeb } from "@relkit/onesignal/client";

export const pushClient = oneSignalWeb({ appId: "<App ID>" });
// #endregion push
