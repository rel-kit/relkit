/** The typed client against the served application, as a visitor the server has identified. */
import { createClient } from "@relkit/client";
import { oc } from "@orpc/contract";
import { server } from "./support.js";

const anything = {
  "~standard": {
    version: 1 as const,
    vendor: "core-app",
    types: undefined as unknown as { input: any; output: any },
    validate: (value: unknown) => ({ value: value as any }),
  },
};
const procedure = () => oc.input(anything).output(anything);
const contract = {
  "relkit.agent.run": procedure(),
  "relkit.agent.load": procedure(),
  "relkit.realtime.subscribe": procedure(),
};

/** Asks the server who this visitor is and keeps the cookies it sets, as a browser does. */
async function visitor(): Promise<Record<string, string>> {
  const response = await fetch(`${server}/_relkit/v1/client/identity`, {
    headers: { origin: server },
  });
  const identity = (await response.json()) as { identityScope: string; sessionEpoch: string };
  const cookies = response.headers.getSetCookie().map((cookie) => cookie.split(";", 1)[0]!);
  const csrf = cookies.find((cookie) => cookie.startsWith("relkit_csrf="))?.split("=")[1] ?? "";
  return {
    origin: server,
    cookie: cookies.join("; "),
    "x-relkit-csrf": csrf,
    "x-relkit-identity-scope": identity.identityScope,
    "x-relkit-session-epoch": identity.sessionEpoch,
  };
}

/** @returns A client over HTTP. */
export async function httpClient() {
  return createClient<typeof contract>({ baseUrl: server, headers: await visitor() });
}
