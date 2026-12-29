/** Verifies bounded native watch failure supervision, invalidation defects and joined cleanup through precise SDK-shaped test adapters. */
import { expect, it } from "@effect/vitest";
import { Deferred, Effect } from "effect";
import { CliCleanup } from "../../src/services/cleanup.service.js";
import { makeDevSessionEngineEffect } from "../../src/commands/dev-session-engine.js";
import { DevSession } from "../../src/commands/dev-session.js";
import { unprintedIssues } from "../../src/cli-cleanup-presentation.js";
import { sessionExitCode } from "../../src/commands/dev-self-stop.js";
import type { DevLogEvent } from "../../src/commands/dev.types.js";
import type { CliCommandContext } from "../../src/main-support-types.js";
import { sourceWatchFixture } from "./source-watch-fixture.js";

const textContext = { json: false } as unknown as CliCommandContext;

it.live(
  "native watch failure is supervised and every stop joins despite another stop throwing",
  () =>
    Effect.gen(function* () {
      const fixture = yield* sourceWatchFixture(true);
      const events: DevLogEvent[] = [];
      const session = new DevSession({
        onLog: (event) => events.push(event),
        projectRoot: process.cwd(),
        compile: () => {
          throw new Error("Unexpected compile.");
        },
        logger: { human: false, json: false },
        installSignalHandlers: false,
      });
      yield* Effect.scoped(
        Effect.gen(function* () {
          const engine = yield* makeDevSessionEngineEffect(session);
          const watcher = yield* engine.watch;
          const reason = new Error("Native watcher failed.");
          fixture.fail(reason);
          for (let index = 0; index < 400; index += 1) fixture.change("change-" + index + ".ts");
          yield* Deferred.await(fixture.stopped);
          yield* engine.wait;
          watcher.close();
          yield* watcher.closeEffect;
          yield* watcher.closeEffect;
          expect(fixture.released).toEqual(["watch", ".env", ".env.test", ".env.test.local"]);
          const evidence = yield* CliCleanup.use((cleanup) => cleanup.snapshot());
          expect(evidence.map((issue) => issue.operation)).toEqual([
            "dev.watch.native",
            "dev.watch.registration.release",
          ]);
          expect(
            evidence[0]?.cause.reasons.some(
              (entry) => entry._tag === "Fail" && entry.error === reason,
            ),
          ).toBe(true);
          expect(session.isStopping).toBe(true);
          expect(events.filter((event) => event.event === "dev.failed")).toMatchObject([
            { level: "error", fields: { failure: { code: "RELKIT_DEV_WATCH_FAILED" } } },
          ]);
          expect(unprintedIssues(evidence).map((issue) => issue.operation)).toEqual([
            "dev.watch.registration.release",
          ]);
        }),
      ).pipe(Effect.provide(fixture.graph));
    }),
  10_000,
);

it.live(
  "a fatal invalidation defect records its cause and requests session shutdown",
  () =>
    Effect.gen(function* () {
      const fixture = yield* sourceWatchFixture(false);
      const primary = new Error("Unexpected invalidation defect.");
      const events: DevLogEvent[] = [];
      const session = new DevSession({
        onLog: (event) => events.push(event),
        projectRoot: process.cwd(),
        compile: () => {
          throw new Error("Unexpected compile.");
        },
        sourceChangedEffect: () => Effect.die(primary),
        logger: { human: false, json: false },
        installSignalHandlers: false,
      });
      yield* Effect.scoped(
        Effect.gen(function* () {
          const engine = yield* makeDevSessionEngineEffect(session);
          yield* engine.watch;
          fixture.change("edited.ts");
          yield* Deferred.await(fixture.stopped);
          yield* engine.wait;
          const evidence = yield* CliCleanup.use((cleanup) => cleanup.snapshot());
          expect(evidence.map((issue) => issue.operation)).toEqual(["dev.watch.worker"]);
          expect(
            evidence[0]?.cause.reasons.some(
              (entry) => entry._tag === "Die" && entry.defect === primary,
            ),
          ).toBe(true);
          expect(session.isStopping).toBe(true);
          expect(events.filter((event) => event.event === "dev.failed")).toMatchObject([
            {
              fields: {
                failure: {
                  code: "RELKIT_DEV_RELOAD_FAILED",
                  causes: [{ message: "Unexpected invalidation defect." }],
                },
              },
            },
          ]);
          expect(sessionExitCode(session, textContext)).toBe(1);
        }),
      ).pipe(Effect.provide(fixture.graph));
    }),
  10_000,
);
