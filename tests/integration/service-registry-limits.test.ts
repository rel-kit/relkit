/**
 * The bounds of a registry read (design D28 to D30): a registry that accepts a request and never
 * answers turns into the provenance warning, or fails `relkit service diff` and `info` reads with
 * `RELKIT_SERVICE_REGISTRY_UNREACHABLE`; a chunked tarball stops at its byte limit; a redirect to
 * another host does not carry the registry's token. The limits are shortened here, so each test
 * takes well under a second.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { Duration, Effect, Layer, Option } from "effect";
import { provenanceWarningEffect } from "../../packages/cli/src/imports/provenance.ts";
import {
  registryContractsEffect,
  registryVersionEffect,
} from "../../packages/cli/src/imports/registry-client.ts";
import { RegistryLimits } from "../../packages/cli/src/imports/registry-limits.ts";
import { fileSystemLayer } from "../../packages/cli/src/services/filesystem.service.ts";
import { httpLayer } from "../../packages/cli/src/services/http.service.ts";
import { PACKAGE, project, useRegistry } from "./service-registry-fixture.ts";

useRegistry();

let hung: ReturnType<typeof Bun.serve> | undefined;
/** Another host, IPv6 loopback, that a redirect points to. */
let other: ReturnType<typeof Bun.serve> | undefined;
/** The `authorization` header of each request, by path. */
const seen = new Map<string, string | null>();

beforeAll(() => {
  hung = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    idleTimeout: 0,
    fetch: (request) => {
      const path = new URL(request.url).pathname;
      seen.set(path, request.headers.get("authorization"));
      if (path === "/redirect/@acme%2fmoyasar")
        return Response.redirect(`http://[::1]:${other!.port}/landing/@acme%2fmoyasar`, 302);
      if (path === "/hang/@acme%2fmoyasar") return new Promise<Response>(() => undefined);
      if (path === "/big/@acme%2fmoyasar")
        return Response.json({
          versions: { "1.5.0": { dist: { tarball: `${base()}big/endless.tgz` } } },
        });
      // A chunked body with no content-length that never ends.
      return new Response(
        new ReadableStream({
          pull: async (controller) => {
            await Bun.sleep(1);
            controller.enqueue(new Uint8Array(4096));
          },
        }),
      );
    },
  });
});

beforeAll(() => {
  other = Bun.serve({
    hostname: "::1",
    port: 0,
    fetch: (request) => {
      seen.set(new URL(request.url).pathname, request.headers.get("authorization"));
      return Response.json({ versions: { "1.5.0": { dist: { attestations: {} } } } });
    },
  });
});

afterAll(() => {
  void hung?.stop(true);
  void other?.stop(true);
});

/** The hung server's URL, ending in `/`. */
function base(): string {
  return `http://127.0.0.1:${hung!.port}/`;
}

/** Short limits for a test. */
function limits(request: number, tarballBytes = 64 * 1024) {
  return { request: Duration.millis(request), provenance: Duration.millis(200), tarballBytes };
}

/** The failure of reading a version's contracts with the given limits. */
function failureOf(root: string, bounds: ReturnType<typeof limits>) {
  return Effect.runPromise(
    Effect.flip(
      registryContractsEffect(root, PACKAGE, "1.5.0").pipe(
        Effect.provide(Layer.merge(httpLayer, fileSystemLayer)),
        Effect.provideService(RegistryLimits, bounds),
      ),
    ),
  );
}

/** A project whose registry is a path of the hung server. */
function projectAt(path: string) {
  return project({ ".npmrc": `registry=${base()}${path}/\n` });
}

test("a registry that never answers gives the provenance warning, not a hang", async () => {
  const root = await projectAt("hang");
  const line = await Effect.runPromise(
    provenanceWarningEffect(root, PACKAGE, "1.5.0").pipe(
      Effect.provideService(RegistryLimits, limits(60_000)),
    ),
  );
  expect(Option.getOrThrow(line)).toMatchObject({
    severity: "warning",
    message: "The provenance of @acme/moyasar@1.5.0 could not be checked.",
    causes: [{ message: "The registry did not answer in 200ms." }],
  });
});

test("a registry that never answers fails a contract read as unreachable", async () => {
  const root = await projectAt("hang");
  const error = await failureOf(root, limits(200));
  expect(error.code).toBe("RELKIT_SERVICE_REGISTRY_UNREACHABLE");
  expect(error.message).toBe(`${base()}hang/ did not answer for @acme/moyasar in 200ms.`);
});

test("a chunked tarball past the byte limit stops reading", async () => {
  const root = await projectAt("big");
  const error = await failureOf(root, limits(5_000, 64 * 1024));
  expect(error.code).toBe("RELKIT_SERVICE_REGISTRY_UNREACHABLE");
  expect(error.message).toBe(`Could not read ${base()}big/endless.tgz.`);
});

test("a redirect to another host does not carry the registry's token", async () => {
  const root = await project({
    ".npmrc": `registry=${base()}redirect/\n//127.0.0.1:${hung!.port}/redirect/:_authToken=secret\n`,
  });
  const entry = await Effect.runPromise(
    registryVersionEffect(root, PACKAGE, "1.5.0").pipe(
      Effect.provide(Layer.merge(httpLayer, fileSystemLayer)),
    ),
  );
  expect(entry.dist.attestations).toEqual({});
  expect(seen.get("/redirect/@acme%2fmoyasar")).toBe("Bearer secret");
  expect(seen.get("/landing/@acme%2fmoyasar")).toBeNull();
});
