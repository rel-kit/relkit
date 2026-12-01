/** The LangGraph checkpointer and memory store of the guide's agent, declared as RelKit resources. */
import { InMemoryStore, MemorySaver } from "@langchain/langgraph";
import { defineCheckpointerDb, defineMemoryDb } from "@relkit/langchain";

// #region persistence
// In-memory drivers for the example; use a supported driver in production.
export const checkpoints = defineCheckpointerDb({
  id: "support.checkpoints",
  client: new MemorySaver(),
});

export const memory = defineMemoryDb({
  id: "support.memory",
  client: new InMemoryStore(),
});
// #endregion persistence
