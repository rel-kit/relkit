const channel = useChannel("announcements.feed", {
  params: {},
  on: {
    posted: () => {
      void messages.refetch();
    },
  },
  onCaughtUp: async () => {
    await messages.refetch();
  },
  onGap: async () => {
    await messages.refetch();
  },
});
