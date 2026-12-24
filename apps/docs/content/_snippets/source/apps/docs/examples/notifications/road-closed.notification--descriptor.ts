export const roadClosed = defineNotification({
  broadcast: true,
  input: z.object({ road: z.string() }),
  content: ({ road }, { locale }) => ({ title: TITLES[locale] ?? "Road closed", body: road }),
});
