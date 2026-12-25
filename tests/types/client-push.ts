/** `usePush` over the service's own types: each browser half names the routes it needs. */
import { usePush, type PushRoutes } from "@relkit/client/react";
import type { ApiRoute, ClientRouteContract } from "@relkit/client";
import { fcmWeb } from "@relkit/fcm/client";
import { oneSignalWeb } from "@relkit/onesignal/client";
import type { NotificationsExport } from "relkit/notifications";
import type { PushClient, ReceivedPush } from "relkit/notifications/provider";
import type { StandardSchemaV1 } from "relkit/schema";
import type { ImportedMemberOf } from "relkit/services";

type Member<Word extends string> = Extract<
  ImportedMemberOf<NotificationsExport, `function:${Word}`>,
  { readonly input: StandardSchemaV1; readonly output: StandardSchemaV1 }
>;

/** A route as the generated client registry types it: JSON of the function's input and output. */
type Route<Word extends string> = ApiRoute<
  ClientRouteContract<
    StandardSchemaV1.InferInput<Member<Word>["input"]>,
    StandardSchemaV1.InferOutput<Member<Word>["output"]>,
    { readonly code: "UNAUTHORIZED"; readonly status: 401 }
  > & { readonly operation: "mutation" }
>;

declare const api: {
  readonly devices: {
    readonly registerDevice: Route<"registerDevice">;
    readonly unregisterDevice: Route<"unregisterDevice">;
  };
  readonly users: { readonly getPushIdentity: Route<"getPushIdentity"> };
  readonly half: { readonly registerDevice: Route<"registerDevice"> };
};

const firebaseConfig = {
  apiKey: "AIza",
  appId: "1:2:web:3",
  projectId: "shop",
  messagingSenderId: "2",
  authDomain: "shop.firebaseapp.com",
};
const firebase = fcmWeb({ firebaseConfig, vapidKey: "BPub" });
const oneSignal = oneSignalWeb({ appId: "d290f1ee-6c54-4b01-90e6-d701748f0851" });

export function Pushes(): void {
  const push = usePush(api.devices, firebase, {
    onMessage: ({ title, url }: ReceivedPush) => void [title.toUpperCase(), url],
  });
  push.permission satisfies "default" | "granted" | "denied" | "unsupported";
  void [push.enabled, push.enable(), push.disable()];
  if (push.error?.code === "PUSH_PROVIDER_FAILED") void push.error.cause;
  if (push.error?.code === "UNAUTHORIZED") push.error.status satisfies 401;
  void usePush(api.users, oneSignal).enable();
}

export function Broken(): void {
  // @ts-expect-error getPushIdentity has no route
  usePush(api.devices, oneSignal);
  // @ts-expect-error neither registerDevice nor unregisterDevice has a route
  usePush(api.users, firebase);
  // @ts-expect-error unregisterDevice has no route
  usePush(api.half, firebase);
  // @ts-expect-error a service account is no web app
  fcmWeb({ firebaseConfig: { project_id: "shop", private_key: "-----BEGIN" }, vapidKey: "BPub" });
}

/** The names of the routes a type error would name. */
type Missing<Adapter extends PushClient, Service> = Exclude<
  keyof PushRoutes<Adapter>,
  keyof Service
>;
"getPushIdentity" satisfies Missing<typeof oneSignal, typeof api.devices>;
"unregisterDevice" satisfies Missing<typeof firebase, typeof api.half>;
