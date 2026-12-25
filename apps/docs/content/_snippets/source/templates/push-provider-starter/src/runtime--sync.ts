// Needed for `groups: true`. RelKit can make one change twice, so both calls can be repeated.
sync: async (change, context) => {
  if (change.kind === "forget") return refused("message", "The provider keeps no users");
  const names = [groupPrefix + change.group, tokenOf(change.member)];
  // `fetch` resolves such a part of a path, so the call would reach another resource.
  if (names.some((name) => name === "." || name === ".."))
    return refused("message", "The provider cannot address the name . or ..");
  const [topic, token] = names.map(encodeURIComponent);
  const method = change.kind === "join" ? "PUT" : "DELETE";
  return call({ method, path: `/topics/${topic}/tokens/${token}` }, context);
},
