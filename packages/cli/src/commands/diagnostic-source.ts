/** Reads the lines of project files that findings are shown with. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Creates the source reader of one report. Nothing is read before a finding asks for it, and each
 * file is read once.
 * @param projectRoot - Root the finding's paths are relative to.
 * @returns A reader that answers nothing for a file it cannot read, such as a removed one.
 */
export function projectSource(projectRoot: string): (file: string) => string | undefined {
  const texts = new Map<string, string | undefined>();

  return (file) => {
    if (!texts.has(file)) {
      texts.set(file, readText(resolve(projectRoot, file)));
    }

    return texts.get(file);
  };
}

function readText(path: string): string | undefined {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return undefined;
  }
}
