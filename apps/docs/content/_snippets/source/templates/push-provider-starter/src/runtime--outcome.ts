function outcomeOf({ status, id, retryAfterMs }: StarterAnswer): PushResult {
  const reason = `The provider answered ${status}`;
  if (status >= 200 && status < 300)
    return id === undefined ? { status: "accepted" } : { status: "accepted", id };
  // The address no longer exists, and RelKit removes the device. Never for a wrong key or project.
  if (status === 410) return { status: "gone", reason };
  if (status === 408 || status === 429 || status >= 500)
    return { status: "retry", reason, ...(retryAfterMs === undefined ? {} : { retryAfterMs }) };
  // "connection" rests every push of the entry: only for what no message, device or user can cause.
  return refused(status === 401 ? "connection" : "message", reason);
}
