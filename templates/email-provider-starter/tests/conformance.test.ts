/**
 * Runs the shared email conformance suite against the starter adapter: the same cases every
 * first-party email adapter runs, one test per case. The starter declares every capability, so no
 * case is reported not applicable. Failure injection uses a store that refuses the next call.
 */
import { describe, expect, test } from "bun:test";
import { EmailProviderError } from "relkit/emails/provider";
import { runConformance } from "@relkit/testing/conformance";
import {
  createEmailsConformanceHarness,
  type EmailFailure,
} from "@relkit/testing/emails-conformance";
import { starterEmail, starterEmailCapabilities } from "../src/index.js";
import {
  createStarterEmailProvider,
  memoryEmailStore,
  runtimeIntegration,
  type StarterEmailStore,
} from "../src/runtime.js";

const emails = memoryEmailStore();
let failure: EmailFailure | undefined;
/** The store, failing its next write the way a provider's answer or a dropped connection would. */
const store: StarterEmailStore = {
  get: (id) => emails.get(id),
  put: async (email) => {
    const next = failure;
    failure = undefined;
    if (next === undefined) return emails.put(email);
    throw "status" in next
      ? new EmailProviderError("Refused by the provider", { status: next.status })
      : new TypeError("fetch failed");
  },
};

// #region harness
const harness = createEmailsConformanceHarness({
  create: () => createStarterEmailProvider({ store }) as never,
  capabilities: starterEmailCapabilities,
  delivered: (id) => emails.get(id),
  fail: (next) => {
    failure = next;
  },
});

describe("starter email conformance", () => {
  for (const item of harness.cases) test(item.description, () => harness.run(item.id));
  test("every case passes and none is not applicable", async () => {
    const report = await runConformance(harness);
    expect(report.results.map((result) => result.outcome)).toEqual(harness.cases.map(() => "pass"));
  });
});
// #endregion harness

test("the descriptor and the runtime registration name the same adapter", () => {
  const descriptor = starterEmail({ from: "Acme <hello@acme.dev>" });
  const registration = runtimeIntegration.registrations[0]!;
  expect(descriptor.adapterId).toBe(registration.adapterId);
  expect(descriptor.integration.integrationId).toBe(runtimeIntegration.integrationId);
  expect(descriptor.behavior.value).toEqual({ capabilities: starterEmailCapabilities });
  expect(() => starterEmail({ timeout: 0 })).toThrow("positive whole number");
});

test("provider extras reach the adapter untouched", async () => {
  const provider = createStarterEmailProvider({ store: emails });
  const { id } = await provider.send(
    {
      from: "Acme <hello@acme.dev>",
      to: ["ada@example.com"],
      cc: [],
      bcc: [],
      subject: "Hi",
      html: "<p>Hi</p>",
      text: "Hi",
      headers: {},
      tags: {},
      attachments: [],
      provider: { stream: "receipts" },
    },
    { signal: new AbortController().signal, entry: "email" },
  );
  expect((await emails.get(id))?.provider).toEqual({ stream: "receipts" });
});
