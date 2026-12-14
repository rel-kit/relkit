/** Exposes user listing, transactional registration and email updates through the immediate users service boundary. */
import { defineService } from "relkit/services";

export const users = defineService({
  functions: ["users.listUsers", "users.registerMember", "users.updateUserEmail"],
});
