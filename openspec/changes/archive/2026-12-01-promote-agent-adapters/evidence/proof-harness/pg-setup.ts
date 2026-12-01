import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
const saver = PostgresSaver.fromConnString(process.env.PROOF_POSTGRES_URL ?? "postgres://proof:proof@127.0.0.1:55432/proof");
await saver.setup();
await saver.end();
console.log("checkpoint tables ready");
