/**
 * A small project for the key tests, beside a package it links from outside any package store,
 * and the helpers that compute its key. Every project is removed after its test.
 */
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Effect } from "effect";
import { checkIdentityEffect } from "../../src/cache/check-identity.js";
import { checkInputsEffect } from "../../src/cache/check-inputs.js";
import { fileSystemLayer } from "../../src/services/filesystem.service.js";

const roots: string[] = [];

/** Removes the projects made since the last call. */
export function cleanProjects(): void {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
}

/**
 * Writes a file, creating its directory.
 * @param path - Absolute path.
 * @param text - Content.
 */
export function write(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

/**
 * Makes the project.
 * @returns The temporary base directory and the project root inside it.
 */
export function project() {
  const base = mkdtempSync(join(tmpdir(), "relkit-cache-key-"));
  roots.push(base);
  const root = join(base, "app");
  write(join(root, "relkit.config.ts"), 'export default { id: "app" };\n');
  write(join(root, "src/hello/service.ts"), "export const hello = 1;\n");
  write(join(root, "tsconfig.json"), "{}\n");
  write(join(root, "bun.lock"), "{}\n");
  write(
    join(root, "package.json"),
    JSON.stringify({ dependencies: { linked: "link:../linked", installed: "1.0.0" } }),
  );
  write(join(base, "linked/package.json"), '{"name":"linked","files":["dist"]}\n');
  write(join(base, "linked/dist/index.js"), "export {};\n");
  write(join(root, "node_modules/installed/package.json"), '{"name":"installed"}\n');
  write(join(root, "node_modules/installed/index.js"), "export {};\n");
  symlinkSync(join(base, "linked"), join(root, "node_modules/linked"), "dir");
  return { base, root };
}

/**
 * Computes the input digest.
 * @param projectRoot - Project root.
 * @param mode - Check mode.
 * @returns The digest.
 */
export const inputs = (projectRoot: string, mode = "development") =>
  checkInputsEffect({ projectRoot, mode }).pipe(Effect.provide(fileSystemLayer));

/**
 * Computes the build identity digest.
 * @param projectRoot - Project root.
 * @returns The digest.
 */
export const identity = (projectRoot: string) =>
  checkIdentityEffect(projectRoot).pipe(Effect.map(({ digest }) => digest));
