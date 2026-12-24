export const routes = defineRoutes({
  GET: { target: "notifications.getPreferences", client: { operation: "query" } },
  PUT: "notifications.setPreference",
});
