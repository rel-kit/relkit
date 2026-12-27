/** The oldest Bun release that RelKit's server runs on; the packages' `engines` name the same one. */
const MINIMUM_BUN = "1.4.1";

/**
 * Refuses to serve on a Bun that is too old. A package manager only warns about `engines`, and an
 * older Bun can stop the whole server when a client leaves early.
 * @param version - Version of the running Bun.
 * @throws An error with the code `RELKIT_BUN_VERSION_UNSUPPORTED`.
 */
export function assertSupportedBun(version: string): void {
  if (Bun.semver.order(version, MINIMUM_BUN) >= 0) return;
  // Without frames, Bun prints the message alone instead of a page of the bundled server's source.
  const frames = Error.stackTraceLimit;
  Error.stackTraceLimit = 0;
  const error = new Error(
    `RelKit needs Bun ${MINIMUM_BUN} or later, and this is Bun ${version}. Run \`bun upgrade\`.`,
  );
  Error.stackTraceLimit = frames;
  throw Object.assign(error, { code: "RELKIT_BUN_VERSION_UNSUPPORTED" });
}
