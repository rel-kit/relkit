/** Requests against the served Core application, and what its tests share. */
import { readFileSync } from "node:fs";

/** Address of the production server under test. */
export const server = process.env.RELKIT_TEST_SERVER_URL ?? "";
if (server === "")
  throw new Error("Set RELKIT_TEST_SERVER_URL; scripts/runtime-http-suite.ts does.");

/** Sends one request and reads the JSON answer. */
export async function call(
  method: string,
  path: string,
  body?: unknown,
  headers: Readonly<Record<string, string>> = {},
): Promise<{ readonly status: number; readonly body: any; readonly headers: Headers }> {
  const response = await fetch(server + path, {
    method,
    // In production a write has to come from the application's own origin.
    headers: {
      origin: server,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text === "" ? undefined : JSON.parse(text),
    headers: response.headers,
  };
}

/** Reads a value until it passes, for work the server finishes after its answer. */
export async function eventually<T>(
  read: () => Promise<T>,
  accept: (value: T) => boolean,
  budgetMs = 15_000,
): Promise<T> {
  const deadline = Date.now() + budgetMs;
  for (;;) {
    const value = await read();
    if (accept(value)) return value;
    if (Date.now() > deadline) throw new Error(`Not accepted in time: ${JSON.stringify(value)}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

/** The server's output so far. */
export const serverLog = (): string =>
  readFileSync(process.env.RELKIT_TEST_SERVER_LOG ?? "", "utf8");

/** A name no other test run uses. */
export const unique = (prefix: string): string => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
