/** The case about a call that is aborted, before it starts and while the provider is silent. */
import { abortedSignal } from "./conformance.js";
import { operationsOf, type Operation } from "./push-conformance-calls.js";
import { expectThat, observe, pushContext } from "./push-conformance-kit.js";
import type { PushConformanceOptions } from "./push-conformance.types.js";

/** How long a request may take to reach the test's stub, and a call to end once it is aborted. */
const ARRIVAL_MS = 3_000;
const END_MS = 1_000;
const LOOK_AGAIN_MS = 5;

/**
 * Checks that an aborted call makes no request, and that an abort ends the request under way. RelKit
 * makes an aborted call again, so a request that goes on can be a second push. `identify` is left
 * out, for it signs without a request.
 */
export async function checkAbort(options: PushConformanceOptions): Promise<void> {
  const requests = (await operationsOf(options)).filter(({ name }) => name !== "identify");
  for (const operation of requests) {
    await checkAbortedBefore(options, operation);
    await checkAbortedMeanwhile(options, operation);
  }
}

async function checkAbortedBefore(
  options: PushConformanceOptions,
  { name, run }: Operation,
): Promise<void> {
  const context = pushContext({ signal: abortedSignal() });
  const { result, calls } = await observe(options, { kind: "accepted" }, async (adapter) => {
    try {
      return await run(adapter, context);
    } catch {
      return "rejected";
    }
  });
  expectThat(
    calls.length === 0 && isMadeAgain(result),
    `${name} went on after its signal was aborted`,
    "the signal of the context to reach the request, so that the call rejects",
    result,
  );
}

async function checkAbortedMeanwhile(
  options: PushConformanceOptions,
  { name, run }: Operation,
): Promise<void> {
  const controller = new AbortController();
  const context = pushContext({ signal: controller.signal });
  const before = (await options.received()).length;
  const hasArrived = async () => (await options.received()).length > before;
  let end: { readonly result: unknown } | undefined;

  options.answer({ kind: "silent" });
  const adapter = await options.create();
  const call = async () => run(adapter, context);
  void call().then(
    (result) => (end = { result }),
    () => (end = { result: "rejected" }),
  );
  await until(async () => end !== undefined || (await hasArrived()), ARRIVAL_MS);
  // The case of the operation itself reports one that ends without a call.
  if (end !== undefined && !(await hasArrived())) return;
  expectThat(
    await hasArrived(),
    `${name} made no call while the provider was silent`,
    "one call, which the stub receives and does not answer",
  );

  controller.abort(new Error("The conformance suite aborted the call"));
  expectThat(
    await until(() => end !== undefined, END_MS),
    `${name} still waited for the provider after its signal was aborted`,
    "the signal of the context to reach the request, so that no call goes on beside the next one",
  );
  expectThat(
    isMadeAgain(end?.result),
    `${name} gave an outcome for a request that was aborted`,
    "the call to reject, or to answer retry, so that RelKit makes it again",
    end?.result,
  );
}

/** Looks until something holds, and tells whether it did within the limit. */
async function until(holds: () => boolean | Promise<boolean>, limitMs: number): Promise<boolean> {
  const deadline = Date.now() + limitMs;
  while (!(await holds())) {
    if (Date.now() >= deadline) return false;
    await new Promise((resolve) => setTimeout(resolve, LOOK_AGAIN_MS));
  }
  return true;
}

/** RelKit makes a call again that rejects or answers `retry`; any other outcome ends the delivery. */
function isMadeAgain(result: unknown): boolean {
  const status = (result as { readonly status?: unknown } | undefined)?.status;
  return result === "rejected" || status === "retry";
}
