/**
 * Rewrites the two `relkit add service` flags whose value is optional before the Effect CLI parser
 * reads them (design D23, Labs). The parser has no optional-value flag, so a bare flag becomes an
 * empty value (`--export=`, `--routes=`), which `cli-command-add.ts` serializes back to the bare
 * flag or the empty prefix:
 *
 * - `--export` names an export with `--from` and is an on/off flag without it, so without `--from`
 *   every `--export` is bare, and `relkit add service --export reports` keeps `reports` as the name.
 * - `--routes` takes a prefix only when the next word starts with `/`, so a name may follow it.
 *
 * Other commands pass through unchanged. The predicates below pick, from the serialized arguments,
 * the add invocations `imports/import-command.ts` runs instead of the scaffold resolver.
 */

/**
 * Makes the optional-value flags of `relkit add service` parseable.
 * @param argv - The arguments after alias normalization.
 * @returns The same arguments, with bare `--export` and `--routes` given an empty value.
 * @experimental
 */
export function normalizeImportArgv(argv: readonly string[]): readonly string[] {
  const words = argv.filter((argument) => !argument.startsWith("-"));
  if (words[0] !== "add" || words[1] !== "service") return argv;
  const from = argv.some((argument) => argument === "--from" || argument.startsWith("--from="));
  return argv.map((argument, index) => {
    const next = argv[index + 1];
    if (argument === "--export" && (!from || next === undefined || next.startsWith("-")))
      return "--export=";
    if (argument === "--routes" && (next === undefined || !next.startsWith("/")))
      return "--routes=";
    return argument;
  });
}

/**
 * Whether serialized add arguments are an import: `service` with `--from`.
 * @param args - The add arguments, kind first.
 * @returns True for `service ... --from <package>`.
 * @experimental
 */
export function isImportInvocation(args: readonly string[]): boolean {
  return (
    args[0] === "service" &&
    args.some((argument) => argument === "--from" || argument.startsWith("--from="))
  );
}

/**
 * Whether serialized add arguments mount a service's middleware: `middleware <service>.<word>`.
 * @param args - The add arguments, kind first.
 * @returns True when the name has one dot.
 * @experimental
 */
export function isMiddlewareMount(args: readonly string[]): boolean {
  return args[0] === "middleware" && /^[a-z][A-Za-z0-9]*\.[a-z][A-Za-z0-9]*$/u.test(args[1] ?? "");
}
