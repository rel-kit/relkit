/**
 * Adds a Better Auth plugin to the application's config file, or removes one, by editing its
 * text: the import from `better-auth/plugins` and the call in `plugins: [...]`. Everything else in
 * the file is kept byte for byte.
 */

/**
 * The export name of a plugin given on the command line: `two-factor` is `twoFactor`.
 * @param plugin - The plugin as typed.
 * @returns Its export name.
 */
export function pluginExport(plugin: string): string {
  return plugin.replace(/-([a-z0-9])/gu, (_match, letter: string) => letter.toUpperCase());
}

const IMPORT = /import\s*\{([^}]*)\}\s*from\s*["']better-auth\/plugins["'];?\n?/u;

/**
 * Whether the config calls the plugin.
 * @param source - The config file.
 * @param name - The plugin's export name.
 * @returns True when `name(` appears in `plugins: [...]`.
 */
export function hasPlugin(source: string, name: string): boolean {
  const list = /plugins\s*:\s*\[([\s\S]*?)\]\s*,?/u.exec(source)?.[1] ?? "";
  return new RegExp(`\\b${name}\\s*\\(`, "u").test(list);
}

/**
 * Adds the plugin's import and its call.
 * @param source - The config file.
 * @param name - The plugin's export name.
 * @returns The new text, unchanged when the plugin is already there.
 * @throws Error when the file has no `betterAuth({ ... })` call to add to.
 */
export function addPlugin(source: string, name: string): string {
  if (hasPlugin(source, name)) return source;
  let text = source;
  const imported = IMPORT.exec(text);
  if (imported === null) {
    const imports = [...text.matchAll(/^import[^;]*;\n/gmu)];
    const last = imports.at(-1);
    const at = last === undefined ? 0 : last.index + last[0].length;
    text = `${text.slice(0, at)}import { ${name} } from "better-auth/plugins";\n${text.slice(at)}`;
  } else {
    const names = imported[1]!
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    if (!names.includes(name))
      text = text.replace(
        IMPORT,
        `import { ${[...names, name].join(", ")} } from "better-auth/plugins";\n`,
      );
  }
  const list = /plugins\s*:\s*\[/u.exec(text);
  if (list !== null) {
    const at = list.index + list[0].length;
    const empty = /^\s*\]/u.test(text.slice(at));
    return `${text.slice(0, at)}${name}()${empty ? "" : ", "}${text.slice(at)}`;
  }
  const call = /betterAuth\(\{/u.exec(text);
  const close = text.lastIndexOf("});");
  if (call === null || close < call.index)
    throw new Error("The config has no betterAuth({ ... }) call to add the plugin to.");
  const before = text.slice(0, close).replace(/\s*$/u, "");
  const comma = before.endsWith(",") || before.endsWith("{") ? "" : ",";
  return `${before}${comma}\n  plugins: [${name}()],\n${text.slice(close)}`;
}

/**
 * Removes the plugin's call and its import.
 * @param source - The config file.
 * @param name - The plugin's export name.
 * @returns The new text, unchanged when the plugin is not there.
 */
export function removePlugin(source: string, name: string): string {
  if (!hasPlugin(source, name)) return source;
  // The call, with one level of nested parentheses in its options, and the comma after it.
  const call = new RegExp(`\\b${name}\\s*\\((?:[^()]|\\([^()]*\\))*\\)\\s*,?\\s*`, "u");
  let text = source.replace(/plugins\s*:\s*\[[\s\S]*?\]/u, (list) =>
    list.replace(call, "").replace(/,\s*\]$/u, "]"),
  );
  const imported = IMPORT.exec(text);
  if (imported !== null) {
    const names = imported[1]!
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item && item !== name);
    text = text.replace(
      IMPORT,
      names.length === 0 ? "" : `import { ${names.join(", ")} } from "better-auth/plugins";\n`,
    );
  }
  return text;
}
