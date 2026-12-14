import { getRelkit } from "relkit";

/** Reads the greetings cache on the handle by its stored ID, the earlier key. */
export async function warm(name: string): Promise<unknown> {
  return getRelkit().cache["hello.greetings"].get({ name });
}
