/** Pure database-service source inventory; application clients are acquired only by the generated host. */
export const generatedDatabaseSources = {
  "src/services/database/service.ts": `/** Registers Better Auth's generated entities and the records and samples probes. */
import { defineDatabase } from "relkit/database";
import { authEntities } from "./entities/auth.entities.js";
import { Record } from "./entities/record.entity.js";
import { Sample } from "./entities/sample.entity.js";

export default defineDatabase({ entities: { ...authEntities, records: Record, samples: Sample } });
`,
  "src/services/database/entities/record.entity.ts": `/** Rows the records probe writes, rolls back and counts. */
import { defineEntity } from "relkit/database";

export const Record = defineEntity("Record", (t) => ({ id: t.id(), value: t.string() }));
`,
  "src/services/database/entities/sample.entity.ts": `/** A floating-point value the numeric probe writes and reads back. */
import { defineEntity } from "relkit/database";

export const Sample = defineEntity("Sample", (t) => ({ id: t.id(), value: t.float() }));
`,
} as const;
