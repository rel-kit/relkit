/** Asks a development session who it is, and says why one that is there cannot be used. */
import { Schema } from "effect";
import {
  INSPECTION_HANDSHAKE_PATH,
  InspectionHandshakeSchema,
  type InspectionDescriptor,
} from "relkit/inspector-api/connection";
import { systemFailure } from "relkit/diagnostics/failure";
import { errorMessage } from "../cli-failure.js";

const HANDSHAKE_TIMEOUT_MS = 2000;

/** The system's words for a session that ended without removing its descriptor. */
const ENDED: ReadonlySet<string> = new Set(["ECONNREFUSED", "ConnectionRefused"]);

/** A live session, a session that ended, or why one that answers cannot be used. */
export type McpHandshake =
  | { readonly state: "live"; readonly descriptor: InspectionDescriptor }
  | { readonly state: "ended" }
  | { readonly state: "unusable"; readonly reason: string };

/**
 * Proves a descriptor belongs to a live session of the same project.
 * @param descriptor - Candidate read from `.relkit/connections`.
 * @returns What answered. The reason names no credential.
 */
export async function mcpHandshake(descriptor: InspectionDescriptor): Promise<McpHandshake> {
  try {
    const response = await fetch(new URL(INSPECTION_HANDSHAKE_PATH, descriptor.endpoint), {
      headers: {
        authorization: `Bearer ${descriptor.token}`,
        "x-relkit-project-id": descriptor.projectId,
        "x-relkit-session-id": descriptor.sessionId,
      },
      redirect: "manual",
      signal: AbortSignal.timeout(HANDSHAKE_TIMEOUT_MS),
    });
    if (!response.ok) {
      await response.body?.cancel();

      return unusable(refusal(response.status));
    }

    return identity(await response.text(), descriptor);
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      return unusable(`it did not answer within ${HANDSHAKE_TIMEOUT_MS / 1000} seconds`);
    }

    const system = systemFailure(error);
    if (system?.found !== undefined && ENDED.has(system.found)) {
      return { state: "ended" };
    }

    return unusable(system?.message ?? errorMessage(error));
  }
}

function identity(text: string, descriptor: InspectionDescriptor): McpHandshake {
  const decoded = Schema.decodeUnknownOption(Schema.fromJsonString(InspectionHandshakeSchema))(
    text,
  );
  if (decoded._tag === "None") {
    return unusable(
      "its answer is not one this version of relkit knows, so `relkit` and `@relkit/cli` may differ in version",
    );
  }

  const { projectId, sessionId } = decoded.value;

  return projectId === descriptor.projectId && sessionId === descriptor.sessionId
    ? { state: "live", descriptor }
    : unusable("another session answers at its address");
}

function refusal(status: number): string {
  return status === 401 || status === 403
    ? `it refused the credentials in .relkit/connections (${status})`
    : `it answered with status ${status}`;
}

function unusable(reason: string): McpHandshake {
  return { state: "unusable", reason };
}
