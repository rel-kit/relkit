/** The entity that the membership example relates to. */
import { defineEntity } from "relkit/database";

export const User = defineEntity("User", (t) => ({ id: t.id(), email: t.string().unique() }));
