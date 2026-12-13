/**
 * Creates a generated application whose image is built from the files `relkit docker` writes. The
 * creator writes the `api` template without installing; this checkout's packages are packed into
 * `vendor/` and pinned with `file:` dependencies and overrides, because the registry cannot serve
 * the versions a release pull request introduces; the chosen package manager then installs and
 * writes its lockfile, and `relkit docker` writes the Dockerfile. The Dockerfile copies `vendor/`
 * beside the manifest, as a user would for a project whose install reads files of its own.
 */
import { cp, mkdir, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { runCli } from "../../packages/cli/src/main.ts";

/** Package managers the image is built from, with the runtime each runs on. */
export const IMAGE_MANAGERS = { bun: "bun", npm: "node", pnpm: "node" } as const;
export type ImageManager = keyof typeof IMAGE_MANAGERS;

type Manifest = {
  name: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  overrides?: Record<string, string>;
};

const workspace = process.cwd();

/** Changes to the generated app before it is installed. */
export interface ImageAppOptions {
  /** Workspace packages added as dependencies. */
  readonly packages?: readonly string[];
  /** Registry packages added as dependencies, by name and version. */
  readonly dependencies?: Readonly<Record<string, string>>;
  /** Directory copied over the generated app, such as a `relkit.config.ts` and its features. */
  readonly overlay?: string;
  /** `relkit.config.ts` written after the overlay. */
  readonly config?: string;
}

/**
 * Creates, installs and prepares one application.
 * @param manager - Package manager that installs it and writes its lockfile.
 * @param roots - Collects the temporary directory for the caller's cleanup.
 * @param options - Added packages and source.
 * @returns The application root with its `Dockerfile` and `.dockerignore`.
 */
export async function createImageApp(
  manager: ImageManager,
  roots: string[],
  options: ImageAppOptions = {},
): Promise<string> {
  const parent = await mkdtemp(join("/tmp", `relkit-image-${manager}-`));
  roots.push(parent);
  const root = join(parent, "app");
  run(
    [
      "bun",
      join(workspace, "packages/create-relkit/dist/bin.js"),
      "my-app",
      "--template",
      "api",
      "--package-manager",
      manager,
      "--directory",
      root,
      "--no-install",
      "--no-git",
    ],
    parent,
  );
  if (options.overlay !== undefined) await cp(options.overlay, root, { recursive: true });
  if (options.config !== undefined) await writeFile(join(root, "relkit.config.ts"), options.config);
  await vendor(root, options.packages ?? [], options.dependencies ?? {});
  run(
    manager === "bun"
      ? ["bun", "install"]
      : manager === "npm"
        ? ["npm", "install"]
        : ["pnpm", "install"],
    root,
  );
  const output: string[] = [];
  const code = await runCli(["docker", "--project-root", root], {
    cwd: root,
    installSignalHandlers: false,
    io: { stdout: (line) => output.push(line), stderr: (line) => output.push(line) },
  });
  if (code !== 0) throw new Error(`relkit docker failed: ${output.join("\n")}`);
  const dockerfile = join(root, "Dockerfile");
  const text = await readFile(dockerfile, "utf8");
  await writeFile(
    dockerfile,
    text.replace(/^(COPY package\.json [^\n]*\n)/gmu, "$1COPY vendor/ ./vendor/\n"),
  );
  return root;
}

/**
 * Packs every workspace package the application uses, with its first-party closure, into
 * `vendor/`, and pins each one to its archive.
 * @param root - Application root.
 * @param added - Workspace packages added as dependencies first.
 * @param registry - Registry packages added as dependencies at their versions.
 * @returns After `package.json` names the archives.
 */
async function vendor(
  root: string,
  added: readonly string[],
  registry: Readonly<Record<string, string>>,
): Promise<void> {
  const packages = await workspacePackages();
  const path = join(root, "package.json");
  const manifest = JSON.parse(await readFile(path, "utf8")) as Manifest;
  for (const name of added) manifest.dependencies = { ...manifest.dependencies, [name]: "*" };
  manifest.dependencies = { ...manifest.dependencies, ...registry };
  const pending = [
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.devDependencies ?? {}),
  ].filter((name) => packages.has(name));
  const closure = new Set<string>();
  while (pending.length > 0) {
    const name = pending.pop()!;
    if (closure.has(name)) continue;
    closure.add(name);
    for (const dependency of Object.keys(packages.get(name)!.manifest.dependencies ?? {}))
      if (packages.has(dependency)) pending.push(dependency);
  }
  const directory = join(root, "vendor");
  await mkdir(directory, { recursive: true });
  const overrides: Record<string, string> = {};
  for (const name of [...closure].sort()) {
    const before = new Set(await readdir(directory));
    run(
      ["bun", "pm", "pack", "--destination", directory, "--quiet"],
      packages.get(name)!.directory,
    );
    const archive = (await readdir(directory)).find((file) => !before.has(file));
    if (archive === undefined) throw new Error(`Packing ${name} wrote no archive.`);
    overrides[name] = `file:./vendor/${archive}`;
    for (const group of [manifest.dependencies, manifest.devDependencies])
      if (group?.[name] !== undefined) group[name] = overrides[name];
  }
  await writeFile(path, `${JSON.stringify({ ...manifest, overrides }, null, 2)}\n`);
  // pnpm reads its overrides from pnpm-workspace.yaml, which the creator writes for pnpm.
  const settings = join(root, "pnpm-workspace.yaml");
  const yaml = await readFile(settings, "utf8").catch(() => undefined);
  if (yaml !== undefined)
    await writeFile(
      settings,
      `${yaml}overrides:\n${Object.entries(overrides)
        .map(([name, spec]) => `  "${name}": "${spec}"\n`)
        .join("")}`,
    );
}

/** @returns Publishable workspace packages by name. */
async function workspacePackages() {
  const packages = new Map<string, { directory: string; manifest: Manifest }>();
  for (const parent of ["packages", "integrations/packages"])
    for (const entry of await readdir(join(workspace, parent), { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const directory = join(workspace, parent, entry.name);
      const text = await readFile(join(directory, "package.json"), "utf8").catch(() => undefined);
      if (text === undefined) continue;
      const manifest = JSON.parse(text) as Manifest & { private?: boolean };
      if (manifest.private !== true) packages.set(manifest.name, { directory, manifest });
    }
  return packages;
}

/**
 * Runs one command and fails with its output.
 * @param command - Executable and arguments.
 * @param cwd - Working directory.
 */
function run(command: readonly string[], cwd: string): void {
  const child = Bun.spawnSync([...command], { cwd, stdout: "pipe", stderr: "pipe" });
  if (child.exitCode !== 0)
    throw new Error(
      `${command.join(" ")} failed (${child.exitCode}):\n${child.stdout.toString()}\n${child.stderr.toString()}`,
    );
}
