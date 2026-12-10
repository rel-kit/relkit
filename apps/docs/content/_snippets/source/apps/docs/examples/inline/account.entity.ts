/** An entity with lifecycle hooks. */
import { defineEntity } from "relkit/database";

export const Account = defineEntity(
  "Account",
  (t) => ({ id: t.id(), email: t.string().unique(), plan: t.string() }),
  {
    hooks: {
      beforeInsert: ({ data }) => {
        if (String(data.email).endsWith("@example.invalid")) throw new Error("Use a real address");
      },
      afterUpdate: ({ row }) => {
        // row is the updated row, or null when no row matched.
      },
    },
  },
);
