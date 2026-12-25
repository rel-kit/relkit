/** Not run by `test:types`: an inbox hook over an application that serves no route for `listInbox`. */
import { useNotifications } from "@relkit/client/react";

type InboxRoutes = Parameters<typeof useNotifications>[0];
declare const notifications: Omit<InboxRoutes, "listInbox">;

export const Inbox = () => useNotifications(notifications);
