/** The welcome email: its input, subject and the template `src/templates/emails/welcome.tsx`. */
import { defineEmail } from "relkit/emails";
import { s } from "relkit/schema";

export default defineEmail({
  id: "accounts.welcome",
  input: s.object({ name: s.string() }),
  subject: ({ name }) => `Welcome, ${name}`,
  examples: { ada: { name: "Ada" } },
});
