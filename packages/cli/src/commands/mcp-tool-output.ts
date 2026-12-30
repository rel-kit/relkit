/** Turns answers of the session and of CLI commands into what an MCP tool returns. */
import { systemFailure } from "relkit/diagnostics/failure";
import { errorMessage } from "../cli-failure.js";
import type { McpRecordCollector } from "./mcp-records.js";
import type { McpProjectCommands, McpSession, McpToolOutput } from "./mcp.types.js";

/**
 * Calls the Inspector API and keeps its JSON body as the tool value.
 * @param session - The session to call.
 * @param path - Absolute path of the endpoint.
 * @param init - Fetch options.
 * @returns The body, or why the endpoint refused or the session was lost.
 */
export async function callApi(
  session: McpSession,
  path: string,
  init?: RequestInit,
): Promise<McpToolOutput> {
  try {
    const response = await session.request(path, init);
    const value = bodyOf(await response.text());

    return response.ok
      ? { value }
      : { isError: true, value: { status: response.status, body: value } };
  } catch (error) {
    return sessionLost(error);
  }
}

/** A body that is not JSON stays text. */
function bodyOf(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

/**
 * Collects the newest records.
 * @param records - The session's collector.
 * @returns Nothing, or why they could not be read.
 */
export async function synced(records: McpRecordCollector): Promise<McpToolOutput | undefined> {
  try {
    await records.sync();

    return undefined;
  } catch (error) {
    return sessionLost(error);
  }
}

function sessionLost<Thrown>(error: Thrown): McpToolOutput {
  const reason = (systemFailure(error)?.message ?? errorMessage(error)).replace(/\.$/u, "");

  return {
    isError: true,
    value: {
      code: "RELKIT_MCP_SESSION_LOST",
      message: `The development session stopped answering: ${reason}. Make sure relkit dev is running, then restart relkit mcp.`,
    },
  };
}

/**
 * Keeps a command's exit status beside its output.
 * @param result - What the command printed and how it ended.
 * @returns The tool value, an error when the command failed or was stopped.
 */
export function commandOutput(
  result: Awaited<ReturnType<McpProjectCommands["check"]>>,
): McpToolOutput {
  const minutes = result.stoppedAfterMinutes;

  return {
    isError: result.exitCode !== 0 || minutes !== undefined,
    value: {
      ...(minutes === undefined
        ? {}
        : {
            code: "RELKIT_MCP_COMMAND_TIMEOUT",
            message: `The command was stopped because it did not finish within ${minutes} minutes.`,
          }),
      exitCode: result.exitCode,
      output: result.output,
      ...(result.stderr.trim() === "" ? {} : { stderr: result.stderr.trim() }),
    },
  };
}
