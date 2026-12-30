/** Checks that a type error placed at its template keeps the fields the printer reads. */
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "bun:test";
import { createDiagnostic } from "relkit/diagnostics";
import { codedFailure } from "relkit/diagnostics/failure";
import { templateTypeDiagnostics } from "../src/commands/check-template-checks.js";
import { TEMPLATE_CHECKS_FILE } from "../src/compiler/index.js";
import { TEMPLATE_CHECK_MARKER } from "../src/compiler/template-checks.js";

test("a relocated type error keeps the values, the owner and the causes", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-template-fields-"));
  try {
    const generated = ".relkit/generated";
    const entry = {
      kind: "email",
      id: "hello.receipt",
      descriptor: "src/hello/emails/receipt.email.ts",
      template: "src/templates/emails/receipt.tsx",
    };
    const source = [`${TEMPLATE_CHECK_MARKER}${JSON.stringify(entry)}`, "null!;"].join("\n");
    await mkdir(join(root, generated), { recursive: true });
    await writeFile(join(root, generated, TEMPLATE_CHECKS_FILE), source);
    const fields = {
      found: "string",
      expected: "number",
      owner: "command" as const,
      causes: [codedFailure({ code: "RELKIT_CHECK_FAILED", message: "It failed." })],
    };

    const [placed] = templateTypeDiagnostics(
      [
        createDiagnostic({
          code: "TS2322",
          severity: "error",
          message: "It does not fit.",
          file: `${generated}/${TEMPLATE_CHECKS_FILE}`,
          line: 2,
          column: 1,
          ...fields,
        }),
      ],
      root,
    );

    expect(placed).toMatchObject({ ...fields, descriptorId: "hello.receipt" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
