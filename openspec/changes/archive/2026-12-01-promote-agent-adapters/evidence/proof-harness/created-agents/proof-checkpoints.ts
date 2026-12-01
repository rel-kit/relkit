/** A durable Postgres checkpointer, so a waiting run survives a server restart. */
import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import { defineCheckpointerDb } from "@relkit/langchain";

export const proofCheckpoints = defineCheckpointerDb({
  id: "hello.proof-checkpoints",
  client: PostgresSaver.fromConnString(
    process.env.PROOF_POSTGRES_URL ?? "postgres://proof:proof@127.0.0.1:55432/proof",
  ),
});
