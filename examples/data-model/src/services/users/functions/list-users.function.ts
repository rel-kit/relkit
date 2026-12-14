/** Lists users of one email domain through the users entity's extend method; the output schema is the entity's row. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";
import { z } from "zod";
import { User } from "@app/services/database/entities/user.entity.js";

export const listUsers = defineFunction({
  input: z.object({ domain: z.string() }),
  output: s.array(User.schema.row.pick("id", "email", "active")),
  handler: ({ domain }, context) => context.database.users.byEmailDomain(domain),
});
