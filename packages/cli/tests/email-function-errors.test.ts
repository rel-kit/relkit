/**
 * A function declares an email under `dependencies.emails`, lists the email errors under `errors`
 * and returns one; `relkit check` accepts it and the graph records both edges.
 */
import { expect, test } from "bun:test";
import { Effect } from "effect";
import { checkProjectEffect } from "../src/commands/check.js";
import { projectCapabilitiesLayer } from "../src/services/project-capabilities.js";
import { registerCommandCleanup } from "../../../tests/fixtures/cli/commands-core-fixture.js";
import { descriptor, template, templateProject, write } from "./template-project.js";

registerCommandCleanup();

test("a function lists emailSendFailed and emailOperationFailed under errors and returns one", async () => {
  const root = await templateProject();
  await descriptor(root, "src/hello/emails/welcome.email.ts", { id: "hello.welcome" });
  await template(root, "src/templates/emails/welcome.tsx", "hello.welcome");
  await write(
    root,
    "src/hello/functions/hello.function.ts",
    `import { defineFunction } from "relkit";
import { emailOperationFailed, emailSendFailed } from "relkit/emails";
import { s } from "relkit/schema";
import welcome from "../emails/welcome.email.js";

const hello = defineFunction({
  id: "hello.say-hello",
  input: s.object({ name: s.string() }),
  output: s.object({ message: s.string() }),
  errors: [emailSendFailed, emailOperationFailed],
  dependencies: { emails: { welcome } },
  handler: async (input, context) => {
    try {
      await context.emails.welcome.send({ to: "ada@example.com", input: { name: input.name } });
    } catch (error) {
      if (error instanceof emailSendFailed) return error;
      throw error;
    }
    return { message: \`Hello, \${input.name}\` };
  },
});

export default hello;
`,
  );
  const result = await Effect.runPromise(
    checkProjectEffect({ projectRoot: root }).pipe(Effect.provide(projectCapabilitiesLayer)),
  );
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  const graph = JSON.parse(result.outputs.graph) as {
    nodes: { id: string; kind: string }[];
    edges: { kind?: string; relationship?: string; from: string; to: string }[];
  };
  const edges = graph.edges.map(
    (edge) => `${edge.kind ?? edge.relationship} ${edge.from} ${edge.to}`,
  );
  expect(edges).toContain("declares-error hello.say-hello emails.send-failed");
  expect(edges).toContain("declares-error hello.say-hello emails.operation-failed");
  expect(edges).toContain("uses-email hello.say-hello hello.welcome");
});
