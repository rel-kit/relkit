/** Owns the ordinary dev session, generated staging directory and native hangup listener after initial validation. */
import { Deferred, Effect } from "effect";
import { join } from "node:path";
import { cliTry } from "../cli-errors.js";
import { cleanupEffect } from "../services/cleanup.service.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import { CliProject } from "../services/project.service.js";
import { acquireDevSessionEffect } from "./dev.js";
import { acquireDevCommandSupport } from "./dev-command-support.js";
import { acquireTypecheckWatch } from "../dev-reload/typecheck-watch.js";
import { typecheckGate, type TypecheckGate } from "../dev-reload/typecheck-gate.js";
import type { DevSession } from "./dev-session.js";
import { sessionExitCode } from "./dev-self-stop.js";
import { settleSessionEffect } from "./dev-session-settle.js";
import { presentTimingsEffect, writeStandardError } from "../timings/timings-present.js";
import type { DevCommandSessionState, DevCommandSupport } from "./dev-command-session.types.js";

/** Fixed supervisor settings of `relkit dev`. */
export const DEV_SESSION_OPTIONS = {
  candidateStopTimeoutMs: 30_000,
  // Liveness and readiness are polled together: a start waits for the later one only.
  candidateVerificationConcurrentHealth: true,
} as const;

/**
 * Runs support and session work within the command's session lifetime.
 * @param state - Accepted initial compiler result and native command policy.
 * @returns The exit status, after support, compiler and session cleanup joins.
 */
export const runDevCommandSession = Effect.fn("Dev.runCommandSession")(
  (state: DevCommandSessionState) =>
    Effect.scoped(
      Effect.gen(function* () {
        const support = yield* acquireDevCommandSupport(state);
        // Holds the type-check from a save's admission until its reload settles.
        const gate = typecheckGate();
        const session = yield* acquireCommandSession(state, support, gate);
        // The session is ready: `--timings` reports the start here, before the watchers begin.
        const write = state.context.io?.stderr ?? writeStandardError;
        yield* presentTimingsEffect(write);
        yield* installCommandHangup(session);
        // The check worker starts now, in the background, and checks once so the first save
        // takes the warm path: a cached start ran none before "Ready", and a save that arrives
        // first waits for it (design D6). A worker that fails to start is started again by that
        // save, which reports the failure.
        const project = yield* CliProject;
        const firstPass = yield* Deferred.make<void>();
        yield* Effect.forkScoped(
          settleSessionEffect({
            worker: project.warmDevelopment(state.projectRoot),
            typecheck: Deferred.await(firstPass),
            log: session.log,
            write,
          }),
        );
        const onFirstPass = () => Deferred.doneUnsafe(firstPass, Effect.void);
        // Types are reported by a parallel watch process; reloads never wait for it.
        if (process.env.RELKIT_DEV_TYPECHECK !== "0")
          yield* acquireTypecheckWatch(state.projectRoot, session.log, { gate, onFirstPass });
        else onFirstPass();
        yield* session.nativeEngine.watch;
        yield* session.nativeEngine.wait;

        return sessionExitCode(session, state.context);
      }),
    ),
);

/**
 * Stages the generated directory and installs the established supervisor callbacks.
 * @param state - Command ports, cancellation and terminal policy.
 * @param support - Compiler and telemetry already acquired in the same Scope.
 * @param gate - The type-check's gate, held while a save is reloaded.
 * @returns Session whose native engine retains last-known-good traffic on rebuild failure.
 */
const acquireCommandSession = Effect.fn("Dev.acquireCommandSession")(function* (
  state: DevCommandSessionState,
  support: DevCommandSupport,
  gate: TypecheckGate,
) {
  const { projectRoot, context, ports, terminal } = state;
  const { compiler, logger, telemetry, inspection } = support;
  const files = yield* CliFileSystem;
  const generatedRoot = join(projectRoot, ".relkit", "generated");
  yield* files.mkdir(generatedRoot);
  const generatedDirectory = yield* Effect.acquireRelease(
    files.stage(join(generatedRoot, ".dev-")),
    (directory) => cleanupEffect("dev.generated.release", files.remove(directory)),
  );
  return yield* acquireDevSessionEffect({
    projectRoot,
    stablePort: ports.backend,
    generatedDirectory,
    signal: context.signal,
    installSignalHandlers: false,
    inspector: ports.inspector,
    compile: compiler.compile,
    reload: compiler.reloadEffect,
    compilerCloseEffect: compiler.closeEffect,
    sourceChangedEffect: () => compiler.invalidateEffect.pipe(Effect.tap(Effect.sync(gate.hold))),
    sourceSettledEffect: () => Effect.sync(gate.release),
    ...DEV_SESSION_OPTIONS,
    logger,
    terminal,
    environment: {
      RELKIT_DEV_LOGS: "1",
      // Installs the generated server's handler-table reload hook (see relkit/host).
      RELKIT_DEV_RELOAD: "1",
      RELKIT_TELEMETRY_FLUSH_TIMEOUT_MS: process.env.RELKIT_TELEMETRY_FLUSH_TIMEOUT_MS ?? "15000",
      ...telemetry.environment,
    },
    inspectionRecords: telemetry.records,
    inspectionIdentity: inspection.identity,
    inspectionPolicy: inspection.policyFor,
    inspectionApplied: inspection.applied,
    inspectionRejected: inspection.rejected,
    onRecord: telemetry.append,
    observability: { append: telemetry.append },
  });
});

/**
 * Owns the native SIGHUP listener until scoped shutdown.
 * @param session - Active session receiving the stop request.
 * @returns Listener acquisition; release removes only this listener.
 */
const installCommandHangup = Effect.fn("Dev.installCommandHangup")(function* (session: DevSession) {
  const hangup = () => {
    session.log({
      level: "info",
      event: "dev.shutdown.requested",
      fields: { signal: "SIGHUP" },
    });
    session.nativeEngine.requestStop(new Error("Received SIGHUP."));
  };
  yield* Effect.acquireRelease(
    cliTry("dev.hangup.install", () => {
      process.on("SIGHUP", hangup);
    }),
    () =>
      cleanupEffect(
        "dev.hangup.remove",
        cliTry("dev.hangup.remove", () => {
          process.removeListener("SIGHUP", hangup);
        }),
      ),
  );
});
