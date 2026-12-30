import type { RuntimeSubprocess } from "relkit/runtime";
import type { CandidateLogEvent, CandidateLogger, CandidateOutput } from "./candidate.types.js";
import type { SupervisorCandidateToken } from "./state-machine.types.js";
import { captureOutputLines } from "./output-lines.js";
import type { OutputChannel, RetainedOutput } from "./candidate-output.types.js";

/** Consumes exactly two native streams under one retained-byte budget. @param child - Owned process.
 * @param logger - Native block sink. @param token - Generation identity. @param directory - Generation path.
 * @param limit - Shared retained-byte budget. @param signal - Owned reader cancellation.
 * @returns The end of the output, which holds the error, after both readers and framing timers release. */
export async function captureOutput(
  child: RuntimeSubprocess,
  logger: CandidateLogger | undefined,
  token: SupervisorCandidateToken,
  directory: string,
  limit: number,
  signal?: AbortSignal,
): Promise<CandidateOutput> {
  const retained: RetainedOutput = { limit, size: 0, truncated: false, parts: [] };
  const capture = async (channel: OutputChannel) => {
    try {
      await captureOutputLines(
        child[channel],
        (output) => logOutput(logger, token, directory, channel, output),
        {
          ...(signal === undefined ? {} : { signal }),
          retain: (bytes) => retain(retained, channel, bytes),
        },
      );
    } catch {
      retained.truncated = true;
    }
  };
  await Promise.all([capture("stdout"), capture("stderr")]);

  return {
    stdout: textOf(retained, "stdout"),
    stderr: textOf(retained, "stderr"),
    truncated: retained.truncated || signal?.aborted === true,
  };
}

/** Adds bytes and drops the oldest ones over the limit, whichever stream wrote them. */
function retain(retained: RetainedOutput, channel: OutputChannel, bytes: Uint8Array): void {
  const { limit, parts } = retained;
  parts.push({ channel, bytes: bytes.slice(-limit) });
  retained.size += Math.min(bytes.byteLength, limit);
  retained.truncated ||= bytes.byteLength > limit;

  while (retained.size > limit) {
    const [oldest] = parts;
    if (oldest === undefined) {
      return;
    }

    const over = retained.size - limit;
    parts.splice(
      0,
      1,
      ...(oldest.bytes.byteLength > over
        ? [{ channel: oldest.channel, bytes: oldest.bytes.subarray(over) }]
        : []),
    );
    retained.size -= Math.min(over, oldest.bytes.byteLength);
    retained.truncated = true;
  }
}

/** Joins what one stream kept; a character that was cut at either end is left out. */
function textOf(retained: RetainedOutput, channel: OutputChannel): string {
  return Buffer.concat(
    retained.parts.filter((part) => part.channel === channel).map((part) => part.bytes),
  )
    .toString("utf8")
    .replace(/^\uFFFD+|\uFFFD$/gu, "");
}

/** Adapts a framed block to the existing native sink. @param logger - Isolated sink.
 * @param token - Generation identity. @param directory - Generation path. @param channel - Fixed stream.
 * @param output - Already bounded native output block. */
function logOutput(
  logger: CandidateLogger | undefined,
  token: SupervisorCandidateToken,
  directory: string,
  channel: OutputChannel,
  output: string,
): void {
  const event: CandidateLogEvent = {
    // The stream says nothing about how bad a line is: many libraries write notes to stderr.
    level: "info",
    event: "candidate.startup-output",
    token,
    directory,
    stream: channel,
    output,
  };
  try {
    logger?.(event);
  } catch {
    // Logging failures must not change candidate lifecycle behavior.
  }
}
