/** Stands in for the generated `context-registry.d.ts` of an application with push entries. */
import type { ApplicationConnectionsOf } from "relkit/config";
import type { PushEntriesOf } from "relkit/notifications/provider";

type App = typeof import("./app.js").default;

declare global {
  namespace Relkit {
    interface ApplicationConnections extends ApplicationConnectionsOf<App> {}
    interface PushEntries extends PushEntriesOf<App> {}
  }
}

export {};
