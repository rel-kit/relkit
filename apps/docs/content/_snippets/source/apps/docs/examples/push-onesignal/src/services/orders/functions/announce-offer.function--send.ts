const { newOffer } = context.notifications.orders;
const active = await newOffer.send({
  to: { provider: { included_segments: ["Active Subscriptions"] } },
  input,
});
const pro = await newOffer.send({
  to: { provider: { filters: [{ field: "tag", key: "plan", relation: "=", value: "pro" }] } },
  input,
});
