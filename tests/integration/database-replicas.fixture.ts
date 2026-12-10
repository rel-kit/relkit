/**
 * A built application whose Postgres entry has a read replica (Labs): `notes.add` writes, and
 * `notes.get` and `notes.list` have `databaseAccess: "read"`.
 */
import { mkdir, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { copyProject } from "../container/lifecycle.fixture.ts";

const repository = join(import.meta.dir, "../..");

/**
 * Copies the minimal application and adds the notes service on a Postgres entry with a replica.
 * @returns The project root, owned by the lifecycle fixture's `roots`.
 */
export async function replicaProject(): Promise<string> {
  const root = await copyProject();
  await symlink(
    join(repository, "integrations/packages/postgres"),
    join(root, "node_modules/@relkit/postgres"),
  );
  const files: Record<string, string> = {
    "relkit.config.ts": `import { defineApp, defineEnv, env as binding } from "relkit/config";
import { postgres } from "@relkit/postgres";

export default defineApp({
  id: "replica-app",
  env: defineEnv({}),
  database: { default: postgres({ replicas: [binding.secret("MAIN_REPLICA_URL")] }) },
});
`,
    "src/store/entities/note.entity.ts": `import { defineEntity } from "relkit/database";

export const Note = defineEntity("Note", (t) => ({ id: t.id(), text: t.string() }));
`,
    "src/store/service.ts": `import { defineDatabase } from "relkit/database";
import { Note } from "./entities/note.entity.js";

export default defineDatabase({ entities: { notes: Note } });
`,
    "src/notes/functions/add.function.ts": `import { defineFunction } from "relkit/functions";
import { s as z } from "relkit/schema";

export default defineFunction({
  id: "notes.add",
  input: z.object({ text: z.string() }),
  output: z.object({ id: z.number() }),
  handler: async (input, context) => ({ id: (await context.database.notes.insert({ data: { text: input.text } })).id }),
});
`,
    "src/notes/functions/get.function.ts": `import { defineFunction } from "relkit/functions";
import { s as z } from "relkit/schema";

export default defineFunction({
  id: "notes.get",
  databaseAccess: "read",
  input: z.object({ id: z.number() }),
  output: z.object({ text: z.string().nullable() }),
  handler: async (input, context) => ({ text: (await context.database.notes.findOne({ where: { id: input.id } }))?.text ?? null }),
});
`,
    "src/notes/functions/list.function.ts": `import { defineFunction } from "relkit/functions";
import { s as z } from "relkit/schema";

export default defineFunction({
  id: "notes.list",
  databaseAccess: "read",
  input: z.object({}),
  output: z.object({ texts: z.array(z.string()) }),
  handler: async (_input, context) => ({ texts: (await context.database.notes.findMany({ orderBy: { id: "asc" } })).map((note) => note.text) }),
});
`,
    "src/notes/service.ts": `import { defineService } from "relkit/services";
import add from "./functions/add.function.js";
import get from "./functions/get.function.js";
import list from "./functions/list.function.js";

export default defineService({ functions: { add, get, list } });
`,
    "src/routes/notes/route.ts": `import { defineRoute } from "relkit/routes";
import notes from "../../notes/service.js";

export const POST = defineRoute({ id: "notes.add-route", target: notes.add });
`,
    "src/routes/notes/get/route.ts": `import { defineRoute } from "relkit/routes";
import notes from "../../../notes/service.js";

export const POST = defineRoute({ id: "notes.get-route", target: notes.get });
`,
    "src/routes/notes/list/route.ts": `import { defineRoute } from "relkit/routes";
import notes from "../../../notes/service.js";

export const POST = defineRoute({ id: "notes.list-route", target: notes.list });
`,
  };
  for (const [path, source] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), source);
  }
  return root;
}
