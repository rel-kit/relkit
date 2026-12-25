import { describe, expect, test } from "bun:test";
import {
  INSPECTOR_API_PROTOCOL,
  INSPECTOR_API_VERSION,
  InspectorApiError,
  createInspectorApiClient,
} from "./api";
import { jobsNotMounted, NO_JOBS_HINT, NO_JOBS_MESSAGE } from "./api-request-utils";

const envelope = (value: Record<string, unknown>, status = 200) =>
  new Response(
    JSON.stringify({ protocol: INSPECTOR_API_PROTOCOL, version: INSPECTOR_API_VERSION, ...value }),
    {
      status,
      headers: { "content-type": "application/json", "x-relkit-api-version": "1" },
    },
  );

describe("inspector API client", () => {
  test("preserves a same-origin proxy prefix", async () => {
    let requestedUrl = "";
    const client = createInspectorApiClient({
      baseUrl: "http://127.0.0.1:9999/_relkit/backend",
      fetch: async (url) => {
        requestedUrl = String(url);
        return envelope({ items: [] });
      },
    });

    await client.list("routes");

    expect(requestedUrl).toBe("http://127.0.0.1:9999/_relkit/backend/_relkit/v1/routes");
  });

  test("negotiates the version and invalidates cached graph data", async () => {
    const requests: RequestInit[] = [];
    const client = createInspectorApiClient({
      cacheTtlMs: 10_000,
      fetch: async (_url, init) => {
        requests.push(init ?? {});
        return envelope({ graph: { nodes: [], edges: [] } });
      },
    });

    await client.graph();
    await client.graph();
    expect(requests).toHaveLength(1);
    expect(new Headers(requests[0]?.headers).get("x-relkit-api-version")).toBe("1");
    client.invalidate(["graph"]);
    await client.graph();
    expect(requests).toHaveLength(2);
  });

  test("a read that asks for the current state is never answered from the cache", async () => {
    let state = "connected";
    let requests = 0;
    const client = createInspectorApiClient({
      cacheTtlMs: 10_000,
      fetch: async () => {
        requests += 1;
        return envelope({ application: { state } });
      },
    });
    const read = (cache?: RequestCache) =>
      client.request<{ application: { state: string } }>("/_relkit/v1/storage", {
        ...(cache === undefined ? {} : { cache }),
      });

    expect((await read()).application.state).toBe("connected");
    state = "disconnected";
    // The tab's cache still holds the first answer for an ordinary read.
    expect((await read()).application.state).toBe("connected");
    expect((await read("no-store")).application.state).toBe("disconnected");
    expect(requests).toBe(2);
  });

  test("retries transient GET failures during backend startup", async () => {
    let attempts = 0;
    const client = createInspectorApiClient({
      cacheTtlMs: 0,
      fetch: async () => {
        attempts += 1;
        return attempts === 1
          ? envelope({ error: "RELKIT_INSPECTOR_GRAPH_UNAVAILABLE" }, 503)
          : envelope({ items: [] });
      },
    });

    await expect(client.list("routes")).resolves.toMatchObject({ items: [] });
    expect(attempts).toBe(2);
  });

  test("a missing service is not asked for again", async () => {
    let attempts = 0;
    const client = createInspectorApiClient({
      cacheTtlMs: 0,
      fetch: async () => {
        attempts += 1;
        return envelope({ error: "RELKIT_INSPECTOR_ACTION_UNSUPPORTED" }, 501);
      },
    });

    await expect(client.list("routes")).rejects.toMatchObject({ status: 501 });
    expect(attempts).toBe(1);
  });

  test("an unmounted jobs route keeps its 404 instead of retrying as invalid JSON", async () => {
    let attempts = 0;
    const client = createInspectorApiClient({
      cacheTtlMs: 0,
      fetch: async () => {
        attempts += 1;
        return new Response("404 Not Found", {
          status: 404,
          headers: { "content-type": "text/plain; charset=UTF-8" },
        });
      },
    });

    const error = await client.jobDefinitions().catch((cause: unknown) => cause);
    expect(error).toMatchObject({ code: "HTTP_404", status: 404 });
    expect(jobsNotMounted(error)).toBe(true);
    expect(attempts).toBe(1);
    expect(
      jobsNotMounted(new InspectorApiError("x", "RELKIT_INSPECTOR_JOBS_UNAVAILABLE", 503)),
    ).toBe(false);
  });

  test("reads the status before the envelope: a Problem Details 404 is HTTP_404", async () => {
    let attempts = 0;
    const client = createInspectorApiClient({
      cacheTtlMs: 0,
      fetch: async () => {
        attempts += 1;
        return new Response(
          JSON.stringify({ type: "about:blank", title: "Not Found", status: 404 }),
          { status: 404, headers: { "content-type": "application/problem+json" } },
        );
      },
    });

    const error = await client.jobDefinitions().catch((cause: unknown) => cause);
    expect(error).toMatchObject({ code: "HTTP_404", status: 404, kind: "http" });
    expect(jobsNotMounted(error)).toBe(true);
    expect(attempts).toBe(1);
  });

  test("a 5xx without an envelope keeps its status and is retried", async () => {
    let attempts = 0;
    const client = createInspectorApiClient({
      cacheTtlMs: 0,
      fetch: async () => {
        attempts += 1;
        return attempts === 1
          ? new Response(JSON.stringify({ message: "bad gateway" }), {
              status: 502,
              headers: { "content-type": "application/json" },
            })
          : envelope({ items: [] });
      },
    });
    await expect(client.list("routes")).resolves.toMatchObject({ items: [] });
    expect(attempts).toBe(2);
  });

  test("a rejected action keeps its body so the page can read the application's answer", async () => {
    const client = createInspectorApiClient({
      cacheTtlMs: 0,
      fetch: async () =>
        envelope(
          {
            error: "RELKIT_INSPECTOR_ACTION_FAILED",
            cause: { status: 401, code: "unauthenticated" },
          },
          409,
        ),
    });
    const error = await client
      .request("/_relkit/v1/actions/functions/a/invoke", { method: "POST", body: "{}" })
      .catch((cause: unknown) => cause);
    expect(error).toMatchObject({
      code: "RELKIT_INSPECTOR_ACTION_FAILED",
      status: 409,
      body: { cause: { status: 401, code: "unauthenticated" } },
    });
  });

  test("a rejected history query carries the server's message and the parameter it names", async () => {
    const message =
      "Observability query status is invalid: expected an HTTP status from 100 to 599 or a class from 1xx to 5xx";
    const client = createInspectorApiClient({
      cacheTtlMs: 0,
      fetch: async () =>
        envelope(
          { error: "RELKIT_OBSERVABILITY_QUERY_INVALID", message, parameter: "status" },
          400,
        ),
    });
    const error = await client
      .request("/_relkit/v1/requests?status=999")
      .catch((cause: unknown) => cause);
    expect(error).toBeInstanceOf(InspectorApiError);
    expect(error).toMatchObject({
      code: "RELKIT_OBSERVABILITY_QUERY_INVALID",
      status: 400,
      message,
      parameter: "status",
    });
    const coded = await createInspectorApiClient({
      cacheTtlMs: 0,
      fetch: async () => envelope({ error: "RELKIT_OBSERVABILITY_QUERY_INVALID" }, 400),
    })
      .request("/_relkit/v1/requests")
      .catch((cause: unknown) => cause);
    expect(coded).toMatchObject({ message: "RELKIT_OBSERVABILITY_QUERY_INVALID" });
    expect((coded as InspectorApiError).parameter).toBeUndefined();
  });

  test("an application without jobs is told apart from a failing jobs service", async () => {
    expect(NO_JOBS_MESSAGE).toBe("This application declares no jobs.");
    expect(NO_JOBS_HINT).toContain("defineJob");
    // A 5xx or a network failure is an outage, never "none declared".
    expect(jobsNotMounted(new InspectorApiError("x", "HTTP_500", 500))).toBe(false);
    expect(
      jobsNotMounted(
        new InspectorApiError("x", "RELKIT_INSPECTOR_DISCONNECTED", undefined, "network"),
      ),
    ).toBe(false);
    expect(jobsNotMounted(new InspectorApiError("x", "HTTP_404", 404))).toBe(true);
  });

  test("falls back immediately when task-first job APIs are unavailable", async () => {
    let attempts = 0;
    const client = createInspectorApiClient({
      cacheTtlMs: 0,
      fetch: async () => {
        attempts += 1;
        return envelope({ error: "RELKIT_INSPECTOR_JOBS_UNAVAILABLE" }, 503);
      },
    });

    await expect(client.jobDefinition("receipts.send-job")).rejects.toMatchObject({
      code: "RELKIT_INSPECTOR_JOBS_UNAVAILABLE",
    });
    expect(attempts).toBe(1);
  });

  test("rejects protocol mismatch and reports network disconnection", async () => {
    const mismatch = createInspectorApiClient({
      cacheTtlMs: 0,
      fetch: async () =>
        new Response(JSON.stringify({ protocol: "wrong", version: 1 }), {
          headers: { "content-type": "application/json" },
        }),
    });
    await expect(mismatch.graph()).rejects.toMatchObject({
      code: "RELKIT_INSPECTOR_PROTOCOL_MISMATCH",
      kind: "protocol",
    });

    const disconnected = createInspectorApiClient({
      fetch: async () => {
        throw new Error("offline");
      },
    });
    await expect(disconnected.graph()).rejects.toBeInstanceOf(InspectorApiError);
    await expect(disconnected.graph()).rejects.toMatchObject({
      code: "RELKIT_INSPECTOR_DISCONNECTED",
      kind: "network",
    });
  });

  test("accepts full and bounded runtime signal pages", async () => {
    const urls: string[] = [];
    const client = createInspectorApiClient({
      cacheTtlMs: 0,
      fetch: async (url) => {
        const requested = new URL(String(url), "http://inspector.test");
        urls.push(requested.toString());
        return requested.searchParams.get("cursor") === "1"
          ? envelope({ items: [{ functionId: "sum", signal: "log", id: "second" }] })
          : envelope({
              items: [{ functionId: "sum", signal: "log", id: "first" }],
              nextCursor: "1",
            });
      },
    });
    const first = await client.query("logs", { functionId: "sum", limit: 1 });
    expect(first.nextCursor).toBe("1");
    const second = await client.query("logs", {
      functionId: "sum",
      limit: 1,
      ...(first.nextCursor === undefined ? {} : { cursor: first.nextCursor }),
    });

    expect(first.items).toEqual([{ functionId: "sum", signal: "log", id: "first" }]);
    expect(second.items).toEqual([{ functionId: "sum", signal: "log", id: "second" }]);
    expect(urls).toHaveLength(2);
    expect(urls[0]).not.toBe(urls[1]);
    expect(new URL(urls[1]!).searchParams.get("cursor")).toBe("1");
  });

  test("loads safe runtime status metadata", async () => {
    let requestedUrl = "";
    const client = createInspectorApiClient({
      fetch: async (url) => {
        requestedUrl = String(url);
        return envelope({ telemetry: { exporters: [] } });
      },
    });

    await expect(client.runtime()).resolves.toMatchObject({ telemetry: { exporters: [] } });
    expect(requestedUrl).toEndWith("/_relkit/v1/runtime");
  });
});
