/** The `--provider` values of `relkit add email` come from one table: a fourth row is everywhere. */
import { expect, test } from "bun:test";
import { emailProviderOption } from "../src/cli-help-add-templates.js";
import { findCliHelp } from "../src/cli-help-model.js";
import {
  EMAIL_PROVIDERS,
  emailProviderChoices,
  emailProviderRow,
  emailProviderValues,
  unknownEmailProviderMessage,
  type EmailProviderRow,
} from "../src/scaffolding/email-providers.js";

const postmark = {
  value: "postmark",
  package: "@relkit/resend",
  factory: "postmark",
  variables: ["POSTMARK_SERVER_TOKEN"],
} as unknown as EmailProviderRow;
const table = [...EMAIL_PROVIDERS, postmark];

test("the help, the prompt and the error list read the table", () => {
  const help = findCliHelp(["add", "email"]);
  const option = help?.options.find((candidate) => candidate.name === "provider");
  expect(option?.description).toBe(emailProviderOption().description);
  expect(option?.description).toContain("resend, usesend, ses");
  expect(
    emailProviderChoices()
      .map((choice) => choice.value)
      .slice(1),
  ).toEqual(["resend", "usesend", "ses"]);
});

test("a fourth row appears in the help, the prompt and the error list", () => {
  expect(emailProviderOption(emailProviderValues(table)).description).toContain(
    "resend, usesend, ses, postmark",
  );
  expect(emailProviderChoices(table).map((choice) => choice.value)).toContain("postmark");
  expect(unknownEmailProviderMessage("mailgun", table)).toContain("resend, usesend, ses, postmark");
  expect(emailProviderRow("postmark", table)).toBe(postmark);
  expect(emailProviderRow("postmark")).toBeUndefined();
});
