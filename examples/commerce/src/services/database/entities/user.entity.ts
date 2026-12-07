/** Users with generated integer identities and unique required email addresses. */
import { defineEntity } from "relkit/database";

export const User = defineEntity("User", (t) => ({
  id: t.id(),
  email: t.string().unique(),
}));
