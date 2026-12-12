/** Sends the welcome email from a function that declares it as a dependency. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";
import welcome from "./welcome.email.js";

export default defineFunction({
  id: "accounts.sign-up",
  input: s.object({ name: s.string(), email: s.string() }),
  output: s.object({ emailId: s.string() }),
  dependencies: { emails: { welcome } },
  handler: async ({ name, email }, context) => {
    const sent = await context.emails.welcome.send({ to: email, input: { name } });
    return { emailId: sent.id };
  },
});
