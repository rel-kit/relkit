/** The application reads the rows of the notifications service, and calls its public functions. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const countUnread = defineFunction({
  input: s.object({}),
  output: s.object({ unread: s.number(), first: s.string().nullable() }),
  dependencies: { databases: ["database"], functions: ["alerts.listInbox"] },
  handler: async (_input, context) => {
    const unread = await context.database.alertsItems.count({ where: { readAt: null } });
    const { items } = await context.functions.alerts.listInbox({ limit: 1 });
    return { unread, first: items[0]?.title ?? null };
  },
});
