import { fcmWeb } from "@relkit/fcm/client";
import { firebaseConfig, vapidKey } from "./firebase-config.js";

export const pushClient = fcmWeb({ firebaseConfig, vapidKey });
