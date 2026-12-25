/** Firebase's service worker, bundled to /firebase-messaging-sw.js at the root of the domain. */
// #region worker
import { initializeApp } from "firebase/app";
import { getMessaging } from "firebase/messaging/sw";
import { firebaseConfig } from "./firebase-config.js";

getMessaging(initializeApp(firebaseConfig));
// #endregion worker
