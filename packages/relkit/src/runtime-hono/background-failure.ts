/** Logs a failure of work that no request waits for: a job attempt, an event delivery, a message. */
import { Effect } from "effect";
import type { EventEngine } from "../engine/materialize-events.types.js";
import type { RegistrationPlan } from "../graph/index.js";
import { isInvocationFailure } from "../invocation/index.js";
import type { TaskExecutor } from "../jobs/index.js";
import type { EscapedRequestOptions } from "./escaped-request.js";
import { httpLoggerLayer } from "./http-logging.js";
import { orElse, recordRequestFailure, type FailedWork } from "./request-failure.js";
import type { RequestOwner } from "./request-owner.js";
import { thrownFailure } from "./thrown-failure.js";

/** Where background failures go, and whose files they name. */
export interface BackgroundFailureOptions extends EscapedRequestOptions {
  readonly plan: Pick<RegistrationPlan, "functions" | "tasks">;
}

/** What RelKit passes to a function that reacts to an event. */
interface DeliveryTrigger {
  readonly event: { readonly id: string; readonly instanceId: string };
  readonly delivery: { readonly attempt: number };
}

/**
 * Writes the one log record of failed background work. Work that was cancelled, by its caller or by
 * a shutdown, did not fail and writes nothing.
 * @param error - The caught value.
 * @param work - What failed.
 * @param options - The application's options.
 * @param owner - Whose code ran, when it is known.
 */
export function recordBackgroundFailure(
  error: unknown,
  work: FailedWork,
  { responseMapping = {}, ...logging }: EscapedRequestOptions,
  owner?: RequestOwner,
): void {
  if (isInvocationFailure(error) && error.kind === "cancellation") {
    return;
  }

  const record = () =>
    Effect.runSync(
      recordRequestFailure(thrownFailure(error), {
        ...responseMapping,
        work,
        ...(owner === undefined ? {} : { owner }),
      }).pipe(Effect.provide(httpLoggerLayer(logging, work.component))),
    );
  // The caller still has the error to pass on, so a record that fails must not take its place.
  orElse(record, undefined);
}

/**
 * Records each failed attempt of a task, whichever jobs service runs it. The caller still receives
 * the error, so the service stores and retries the run as before.
 * @param executor - Runs the tasks.
 * @param options - Reads the application's options when a task fails.
 * @returns An executor with the same results.
 * @example recordTaskFailures(createTaskExecutor({ tasks }), () => ({ plan, responseMapping }));
 */
export function recordTaskFailures(
  executor: TaskExecutor,
  options: () => BackgroundFailureOptions,
): TaskExecutor {
  return Object.freeze<TaskExecutor>({
    execute: async (envelope, binding) => {
      try {
        return await executor.execute(envelope, binding);
      } catch (error) {
        // A task that sleeps leaves its handler with a value of the jobs service, and goes on later.
        if (binding.isSuspension?.(error) !== true) {
          const { plan, ...logging } = options();
          const { taskId, jobId, runId } = envelope;
          const attempt = envelope.attempt ?? binding.run.attempt ?? 1;
          const work = {
            component: "job",
            name: "Job attempt",
            details: { "relkit.job.id": jobId, "relkit.run.id": runId, "relkit.attempt": attempt },
          };
          recordBackgroundFailure(error, work, logging, owned("task", taskId, plan));
        }
        throw error;
      }
    },
  });
}

/**
 * Records each failed delivery of an event, whether or not its provider delivers it again.
 * @param engine - Runs the functions that react to events.
 * @param options - Reads the application's options when a function fails.
 * @returns An engine with the same results.
 * @example recordEventFailures({ invoke }, () => ({ plan, responseMapping }));
 */
export function recordEventFailures(
  engine: EventEngine,
  options: () => BackgroundFailureOptions,
): EventEngine {
  return Object.freeze<EventEngine>({
    invoke: async (request) => {
      try {
        return await engine.invoke(request);
      } catch (error) {
        const { plan, ...logging } = options();
        const { event, delivery } = request.trigger as DeliveryTrigger;
        const work = {
          component: "event",
          name: "Event delivery",
          details: {
            "relkit.event.id": event.id,
            "relkit.event.instance.id": event.instanceId,
            "relkit.attempt": delivery.attempt,
          },
        };
        recordBackgroundFailure(error, work, logging, owned("function", request.functionId, plan));
        throw error;
      }
    },
  });
}

function owned(
  kind: "function" | "task",
  id: string,
  { functions, tasks = [] }: BackgroundFailureOptions["plan"],
): RequestOwner {
  const fileOf = (nodes: readonly { readonly id: string; readonly source: { file: string } }[]) =>
    nodes.find((node) => node.id === id)?.source.file;
  const file = fileOf(kind === "task" ? tasks : functions);

  return {
    kind,
    id,
    functionFile: (functionId) => functions.find((node) => node.id === functionId)?.source.file,
    ...(file === undefined ? {} : { file }),
  };
}
