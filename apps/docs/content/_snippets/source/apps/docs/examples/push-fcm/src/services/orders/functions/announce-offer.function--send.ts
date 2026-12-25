const { newOffer } = context.notifications.orders;
const news = await newOffer.send({ to: { provider: { topic: "news" } }, input });
const arabicNews = await newOffer.send({
  to: { provider: { condition: "'news' in topics && 'ar' in topics" } },
  input,
});
