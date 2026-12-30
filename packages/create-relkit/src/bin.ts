#!/usr/bin/env node
/** Package-runner bootstrap; creation runs in this process on Bun or Node. */

const CODE = "RELKIT_CLI_START_FAILED";
const entry = new URL(import.meta.url.endsWith(".ts") ? "./cli.ts" : "./cli.js", import.meta.url);
try {
  const { main } = await import(entry.href);
  await main(process.argv.slice(2));
} catch (cause) {
  process.exitCode = 1;
  try {
    const { causeOf } = await import("relkit/diagnostics/failure");
    const { outputForm, printFailure } = await import("relkit/diagnostics/failure-printer");
    const form = outputForm(process.argv.slice(2), {
      stream: process.stderr,
      environment: process.env,
    });
    const { stream, lines } = printFailure(causeOf(cause, CODE), form, "create");
    process[stream].write(`${lines.join("\n")}\n`);
  } catch {
    // An interrupted install may miss the printer too.
    process.stderr.write(`${CODE}: ${cause instanceof Error ? cause.message : String(cause)}\n`);
  }
}
