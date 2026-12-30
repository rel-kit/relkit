import { Context, Effect, Layer } from "effect";
import {
  CliFailureError,
  cliAdapterError,
  cliOriginalError,
  cliPromise,
  cliTry,
  type CliAdapterError,
} from "../cli-errors.js";
import { createFailure, type Failure } from "relkit/diagnostics/failure";
import { failWith, recordOf } from "../cli-failure.js";
import { observeCli } from "../cli-runtime.js";
import { CliProcess, processLayer } from "../services/process.service.js";
import type { PortProbeOperations } from "./port-availability.types.js";
import { runtime } from "../runtime/index.js";

const PORT_TAKEN = "RELKIT_PORT_IN_USE";

/** Why the system refuses an address that nothing else uses. */
const UNUSABLE = new Map([
  [
    "EACCES",
    {
      why: "the system does not let this user listen on it",
      fix: "Choose a port from 1024 up, or give the process the right to use the lower ones.",
    },
  ],
  [
    "EADDRNOTAVAIL",
    {
      why: "this machine does not have the address",
      fix: "Set `RELKIT_HOSTNAME` to an address of this machine, such as `0.0.0.0`.",
    },
  ],
]);

/** Native listener probing with scoped subprocess authority for occupied-port details. */
export class CliPortProbe extends Context.Service<CliPortProbe, PortProbeOperations>()(
  "relkit/cli/PortProbe",
) {}

/**
 * Captures process authority; every finite probe owns and closes its own listener.
 * @returns A Layer requiring CliProcess without starting listeners during acquisition.
 * @example
 * ```ts
 * import { Effect } from "effect";
 * await Effect.runPromise(CliPortProbe.use((probe) => probe.check(0, "127.0.0.1", "--port")).pipe(Effect.provide(portProbeLayer)));
 * ```
 */
export const portProbeLive = Layer.effect(
  CliPortProbe,
  Effect.gen(function* () {
    const processes = yield* CliProcess;
    return CliPortProbe.of({
      check: Effect.fn("PortProbe.check")(
        function* (port, hostname, override) {
          if (port === 0) return;
          return yield* Effect.scoped(
            Effect.gen(function* () {
              yield* Effect.acquireRelease(
                cliPromise("port.bind", () =>
                  runtime.serve({ hostname, port, fetch: () => new Response() }),
                ),
                (probe) =>
                  cliPromise("port.close", async () => {
                    await probe.stop(true);
                  }).pipe(
                    // A failed close is the probe's primary failure, since availability requires a closed listener.
                    Effect.catch((error) => Effect.die(cliOriginalError(error))),
                  ),
              );
            }),
          ).pipe(
            Effect.catchTag("CliAdapterError", (error) =>
              Effect.gen(function* () {
                const original = cliOriginalError(error);
                if (!isAddressInUse(original)) {
                  return yield* unusableAddress(error, port, hostname);
                }

                const owner = yield* processes
                  .run({
                    command: "lsof",
                    args: ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN"],
                    cwd: process.cwd(),
                    maximumOutputBytes: 65_536,
                  })
                  .pipe(
                    Effect.map((result) =>
                      result.exitCode === 0
                        ? listeningOwner(result.stdout)
                        : "another process (PID unavailable)",
                    ),
                    Effect.catchTag("CliAdapterError", () =>
                      Effect.succeed("another process (PID unavailable)"),
                    ),
                  );
                return yield* Effect.fail(
                  cliAdapterError(
                    "port.occupied",
                    failWith({
                      code: PORT_TAKEN,
                      message: `Port ${port} on ${hostname} is already in use by ${owner}.`,
                      fix: { text: `Stop it, or choose another port with \`${override}\`.` },
                    }),
                  ),
                );
              }),
            ),
          );
        },
        (effect) => observeCli("port.check", effect),
      ),
    });
  }),
);

/** Explicit finite port dependency graph. */
export const portProbeLayer = portProbeLive.pipe(Layer.provide(processLayer));

/**
 * Projects only the process label and PID from native lsof output.
 * @param output - Captured native listing.
 * @returns Existing occupied-port owner text, falling back when no row is available.
 */
function listeningOwner(output: string): string {
  const columns = output.trim().split(/\r?\n/)[1]?.trim().split(/\s+/);
  return columns?.[0] !== undefined && columns[1] !== undefined
    ? `${columns[0]} (PID ${columns[1]})`
    : "another process (PID unavailable)";
}

/**
 * Tells a port that another program uses from any other failed check.
 * @param error - The failure of a check.
 * @returns Whether another program listens on the port.
 */
export function isPortTaken(error: CliAdapterError): boolean {
  const original = cliOriginalError(error);

  return original instanceof CliFailureError && original.code === PORT_TAKEN;
}

/**
 * Says why a port cannot be used, without looking for the program that uses it.
 * @typeParam Thrown - What the listener threw, narrowed here.
 * @param thrown - The failed bind.
 * @param address - The port and the host it was tried on.
 * @returns The record, which names the port.
 */
export function portFailure<Thrown>(
  thrown: Thrown,
  { port, hostname }: { readonly port: number; readonly hostname: string },
): Failure {
  const error = cliAdapterError("port.bind", thrown);

  return isAddressInUse(thrown)
    ? createFailure({
        code: PORT_TAKEN,
        message: `Port ${port} on ${hostname} is already in use.`,
        fix: { text: "Stop the program that listens on it, or choose another port." },
      })
    : recordOf(unusableAddress(error, port, hostname));
}

/** Names the address a server may not listen on, or does not have; other errors are unchanged. */
function unusableAddress(error: CliAdapterError, port: number, hostname: string): CliAdapterError {
  const original = cliOriginalError(error);
  const code = original instanceof Error && "code" in original ? original.code : undefined;
  const reason = typeof code === "string" ? UNUSABLE.get(code) : undefined;
  if (reason === undefined) {
    return error;
  }

  return cliAdapterError(
    error.operation,
    failWith({
      code: "RELKIT_PORT_UNAVAILABLE",
      message: `Port ${port} on ${hostname} cannot be used: ${reason.why}.`,
      found: `${code}`,
      fix: { text: reason.fix },
    }),
  );
}

/**
 * Recognizes the existing occupied-address native failure.
 * @param error - Original native bind failure.
 * @returns Whether the failure indicates an occupied address.
 */
function isAddressInUse(error: unknown): boolean {
  return (
    error instanceof Error &&
    (("code" in error && error.code === "EADDRINUSE") ||
      /address already in use/i.test(error.message))
  );
}
