/** The `--project-root` option of `relkit check` and `relkit dev`, read before the parser runs. */
import { resolve } from "node:path";

/**
 * The application root of a `check` or `dev` invocation.
 * @param args - The command's arguments.
 * @param cwd - The invocation's directory.
 * @returns `--project-root` resolved against it, or the directory itself.
 */
export function projectRootOf(args: readonly string[], cwd: string): string {
  const at = args.indexOf("--project-root");
  const inline = args.find((arg) => arg.startsWith("--project-root="));
  const value = at === -1 ? inline?.slice("--project-root=".length) : args[at + 1];
  return value === undefined ? cwd : resolve(cwd, value);
}
