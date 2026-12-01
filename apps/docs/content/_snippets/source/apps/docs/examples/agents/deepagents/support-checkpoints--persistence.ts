// In-memory drivers for the example; use a supported driver in production.
export const checkpoints = defineCheckpointerDb({
  id: "support.checkpoints",
  client: new MemorySaver(),
});

export const memory = defineMemoryDb({
  id: "support.memory",
  client: new InMemoryStore(),
});
