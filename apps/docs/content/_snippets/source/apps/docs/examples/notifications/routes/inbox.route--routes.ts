export const routes = defineRoutes({
  GET: { target: "notifications.listInbox", client: { operation: "query" } },
});
