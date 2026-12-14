/** Sends the welcome email from a function that declares it as a dependency. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const signUp = defineFunction({
  input: s.object({ name: s.string(), email: s.string() }),
  output: s.object({ emailId: s.string() }),
  dependencies: { emails: ["accounts.welcome"] },
  handler: async ({ name, email }, context) => {
    const sent = await context.emails.accounts.welcome.send({ to: email, input: { name } });
    return { emailId: sent.id };
  },
});
