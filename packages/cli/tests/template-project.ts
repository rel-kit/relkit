/**
 * Builds applications with emails and PDFs for the template tests: a copy of the minimal flat
 * application, or the same in the grouped layout, plus descriptor, template and configuration
 * files written as each test needs them.
 */
import { mkdir, realpath, rename, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { Effect } from "effect";
import { checkProjectEffect } from "../src/commands/check.js";
import { projectCapabilitiesLayer } from "../src/services/project-capabilities.js";
import { copyProject } from "../../../tests/fixtures/cli/commands-core-fixture.js";

/** The email and PDF engine packages, linked from relkit's own installation. */
const ENGINE = ["react", "react-dom", "react-email", "takumi-pdf"] as const;

/**
 * Links the email and PDF engines into a project, as an application that installed them has.
 * @param root - Project root.
 */
export async function linkEmailEngine(root: string): Promise<void> {
  await mkdir(join(root, "node_modules"), { recursive: true });
  for (const name of ENGINE)
    await symlink(
      await realpath(resolve(import.meta.dir, "../../relkit/node_modules", name)),
      join(root, "node_modules", name),
      "dir",
    );
}

/**
 * Copies the minimal application.
 * @param layout - `flat` keeps `src/hello`; `grouped` moves it to `src/services/hello`.
 * @returns The project root.
 */
export async function templateProject(layout: "flat" | "grouped" = "flat"): Promise<string> {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  // The expected outputs of the compiler fixture are not part of the application.
  for (const file of ["expected.diagnostics.json", "expected.graph.json", "expected.exit-code"])
    await rm(join(root, file), { force: true });
  await linkEmailEngine(root);
  if (layout === "grouped") {
    await mkdir(join(root, "src/services"), { recursive: true });
    await rename(join(root, "src/hello"), join(root, "src/services/hello"));
    await write(
      root,
      "src/routes/hello/[name]/route.ts",
      `import { defineRoute } from "relkit";
import hello from "../../../services/hello/service.js";

export const GET = defineRoute({ id: "hello.route", target: hello.sayHello });
`,
    );
  }
  return root;
}

/**
 * Writes one file, creating its folder.
 * @param root - Project root.
 * @param path - Project-relative path.
 * @param text - Content.
 */
export async function write(root: string, path: string, text: string): Promise<void> {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), text);
}

/** Options of a descriptor file. */
interface DescriptorOptions {
  readonly id: string;
  readonly template?: string;
  readonly fields?: readonly string[];
  readonly examples?: string;
}

/**
 * Writes an email or a PDF descriptor.
 * @param root - Project root.
 * @param path - Project-relative path of the descriptor.
 * @param options - Its id, template, input fields and examples.
 */
export async function descriptor(
  root: string,
  path: string,
  options: DescriptorOptions,
): Promise<void> {
  const email = path.endsWith(".email.ts");
  const fields = options.fields ?? ["name"];
  const examples =
    options.examples ?? `{ first: { ${fields.map((field) => `${field}: "a"`).join(", ")} } }`;
  await write(
    root,
    path,
    `import { ${email ? "defineEmail" : "definePdf"} } from "relkit/${email ? "emails" : "pdfs"}";
import { s } from "relkit/schema";

export default ${email ? "defineEmail" : "definePdf"}({
  id: ${JSON.stringify(options.id)},
  input: s.object({ ${fields.map((field) => `${field}: s.string()`).join(", ")} }),
  ${email ? 'subject: "Hello"' : 'size: "a4",\n  filename: "file.pdf"'},
  examples: ${examples},${options.template === undefined ? "" : `\n  template: ${JSON.stringify(options.template)},`}
});
`,
  );
}

/**
 * Writes a template that reads its props by id and renders no JSX, so it needs no React types.
 * @param root - Project root.
 * @param path - Project-relative path of the template.
 * @param id - The descriptor id it types its props by.
 * @param extra - Extra source lines, such as imports.
 */
export async function template(root: string, path: string, id: string, extra = ""): Promise<void> {
  const entry = path.includes("/pdfs/") ? "relkit/pdfs" : "relkit/emails";
  await write(
    root,
    path,
    `import type { TemplateProps } from "${entry}";
${extra}
export default function Template(props: TemplateProps<${JSON.stringify(id)}>) {
  return String(props);
}
`,
  );
}

/** The `tsconfig.json` of a project whose templates are type-checked. */
export const TEMPLATE_TSCONFIG = {
  compilerOptions: {
    target: "ES2022",
    module: "NodeNext",
    moduleResolution: "NodeNext",
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    jsx: "react-jsx",
  },
  include: ["src/**/*.ts", "src/templates/**/*.tsx"],
  files: [".relkit/generated/route-module-checks.ts", ".relkit/generated/template-checks.ts"],
};

/**
 * Writes `tsconfig.json`.
 * @param root - Project root.
 * @param config - Its content.
 */
export function tsconfig(root: string, config: unknown = TEMPLATE_TSCONFIG): Promise<void> {
  return write(root, "tsconfig.json", `${JSON.stringify(config, null, 2)}\n`);
}

/**
 * Runs the real check pipeline.
 * @param projectRoot - Project root.
 * @param typecheck - Whether to type-check the project.
 * @returns The check result.
 */
export function check(projectRoot: string, typecheck = false) {
  return Effect.runPromise(
    checkProjectEffect({ projectRoot, typecheck }).pipe(Effect.provide(projectCapabilitiesLayer)),
  );
}

/**
 * Lists the codes of a result's diagnostics.
 * @param result - A check result.
 * @param code - The code to keep.
 * @returns The matching diagnostics.
 */
export function coded<Entry extends { readonly code: string }>(
  result: { readonly diagnostics: readonly Entry[] },
  code: string,
): readonly Entry[] {
  return result.diagnostics.filter((entry) => entry.code === code);
}
