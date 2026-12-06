/** Regresses generated application context admission. */
import { expect, test } from "bun:test";
import ts from "relkit-typescript";
import { join } from "node:path";
import { project, registerAddCleanup } from "./add-acceptance-fixture.js";

registerAddCleanup();

test("each template admits generated context declarations to the TypeScript program", async () => {
  for (const template of ["minimal", "api", "agent", "fullstack", "tasks"]) {
    const root = await project(template);
    const generated = join(root, ".relkit/generated");
    await Bun.write(
      join(generated, "context-registry.d.ts"),
      "declare namespace Relkit { interface ApplicationEnv { TOOLING_PROBE: string } }\n",
    );
    await Bun.write(join(generated, "route-module-checks.ts"), "export {};\n");
    await Bun.write(
      join(root, "src/tooling-probe.ts"),
      "const env: Relkit.ApplicationEnv = { TOOLING_PROBE: 'yes' }; export { env };\n",
    );
    const config = ts.readConfigFile(join(root, "tsconfig.json"), ts.sys.readFile);
    const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
    const roots = parsed.fileNames.filter((name) =>
      /tooling-probe\.ts$|context-registry\.d\.ts$/.test(name),
    );
    const program = ts.createProgram(roots, { ...parsed.options, noLib: true, noResolve: true });
    const diagnostics = program
      .getSemanticDiagnostics()
      .filter((d) => d.file?.fileName.endsWith("tooling-probe.ts"));
    expect(diagnostics.map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"))).toEqual(
      [],
    );
  }
}, 30000);
