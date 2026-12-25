/** The post of an application action that the email, PDF and notification pages share. */
import { INSPECTOR_API_BASE } from "./api-types";
import type { InspectorApiClient } from "./api";
import { retryOnStaleGeneration, type ActionIdentity } from "./inspector-actions";

/** The client an action needs: it reads the graph again when the application was reloaded. */
export type ActionClient = Pick<InspectorApiClient, "request" | "graph" | "invalidate">;

/** The fields of an action, with the key of the send it repeats. */
export type ActionBody = Readonly<Record<string, unknown>> & { readonly idempotencyKey?: string };

/**
 * Posts one action with an idempotency key, a fresh one unless the body has its own; after an
 * application reload the action is sent once more on the new generation.
 */
export function postAction<T>(
  client: ActionClient,
  path: string,
  identity: ActionIdentity,
  { idempotencyKey = crypto.randomUUID(), ...body }: ActionBody,
): Promise<T> {
  return retryOnStaleGeneration(client, identity, (current) =>
    client.request<T>(`${INSPECTOR_API_BASE}/actions/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
      body: JSON.stringify({ ...current, idempotencyKey, ...body }),
    }),
  );
}
