/** The process of a generation: `server-child <entry>`. */
import { runServerEntry } from "./server-entry.js";

const entry = process.argv[2];
if (entry !== undefined) {
  await runServerEntry(entry);
}
