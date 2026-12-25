const archived = useInfiniteRoute(api.notifications.listInbox, {
  initialPageParam: "",
  input: (cursor) => ({ filter: "archived" as const, ...(cursor && { cursor }) }),
  getNextPageParam: (page) => page.nextCursor,
});
