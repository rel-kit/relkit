function requestOf(
  message: PushMessage<StarterPushFields>,
  receiver: { readonly to: string } | { readonly topic: string },
  idempotencyKey: string,
): Readonly<Record<string, unknown>> {
  const { title, body, url, imageUrl, data, urgency, collapseKey, ttlSeconds } = message;
  return {
    title,
    ...(body === undefined ? {} : { body }),
    ...(url === undefined ? {} : { url }),
    ...(imageUrl === undefined ? {} : { image: imageUrl }),
    data,
    priority: urgency === "passive" ? "normal" : "high",
    ...(collapseKey === undefined ? {} : { collapse_key: collapseKey }),
    ttl: ttlSeconds,
    ...message.provider,
    idempotency_key: idempotencyKey,
    ...receiver,
  };
}
