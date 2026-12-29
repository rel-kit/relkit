/**
 * The configured-registry client and the provenance warning (design D28 to D30): which registry a
 * project reads, its tokens, the in-memory tarball reader, and one warning line for a version with
 * no provenance or an unreachable registry, none for an attested version.
 */
import { expect, test } from "bun:test";
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { Effect, Option } from "effect";
import { provenanceWarningEffect } from "../../packages/cli/src/imports/provenance.ts";
import {
  parseNpmrc,
  registryConfigEffect,
} from "../../packages/cli/src/imports/registry-config.ts";
import { tarballFileText } from "../../packages/cli/src/imports/registry-tar.ts";
import { fileSystemLayer } from "../../packages/cli/src/services/filesystem.service.ts";
import {
  application,
  cli,
  PACKAGE,
  project,
  registryUrl,
  requests,
  tarball,
  useRegistry,
} from "./service-registry-fixture.ts";

useRegistry();

/** The registry settings of a project. */
function settings(root: string, name = PACKAGE) {
  return Effect.runPromise(registryConfigEffect(root, name).pipe(Effect.provide(fileSystemLayer)));
}

/** The provenance warning of a version. */
function warning(root: string, version: string) {
  return Effect.runPromise(
    provenanceWarningEffect(root, PACKAGE, version).pipe(
      Effect.map(Option.map(({ message }) => message)),
    ),
  );
}

test("a version with provenance gives no warning", async () => {
  expect(await warning(await application(), "1.6.0")).toEqual(Option.none());
});

test("a version without provenance gives one warning naming the package and version", async () => {
  const root = await application();
  expect(await warning(root, "1.5.0")).toEqual(
    Option.some(`@acme/moyasar@1.5.0 has no provenance attestation in ${registryUrl()}.`),
  );
});

test("an unreachable registry gives one warning and never fails", async () => {
  const root = await application({ ".npmrc": "registry=http://127.0.0.1:1/\n" });
  const line = Option.getOrThrow(await warning(root, "1.6.0"));
  expect(line).toStartWith("The provenance of @acme/moyasar@1.6.0 could not be checked.");
  expect(line.split("\n")).toHaveLength(1);
});

test("an unknown version gives the warning too", async () => {
  const line = Option.getOrThrow(await warning(await application(), "9.9.9"));
  expect(line).toStartWith("The provenance of @acme/moyasar@9.9.9 could not be checked.");
});

test("npm_config_registry wins over the project's .npmrc", async () => {
  const root = await project({ ".npmrc": "registry=http://127.0.0.1:1/\n" });
  process.env["npm_config_registry"] = registryUrl();
  try {
    expect(await settings(root)).toMatchObject({
      registry: registryUrl(),
      source: "npm_config_registry",
    });
  } finally {
    delete process.env["npm_config_registry"];
  }
});

test("the user's .npmrc is read when the project has none, then the default", async () => {
  const user = await project({ ".npmrc": "registry=https://user.example.test\n" });
  const root = await project({ ".npmrc": "" });
  const saved = process.env["npm_config_userconfig"];
  process.env["npm_config_userconfig"] = `${user}/.npmrc`;
  try {
    expect(await settings(root)).toMatchObject({ registry: "https://user.example.test/" });
  } finally {
    process.env["npm_config_userconfig"] = saved;
  }
  expect(await settings(root)).toMatchObject({
    registry: "https://registry.npmjs.org/",
    source: "default",
  });
});

test("a scope's registry wins over registry, for that scope only", async () => {
  const root = await project({
    ".npmrc": "registry=https://all.example.test/\n@acme:registry=https://acme.example.test/\n",
  });
  expect(await settings(root)).toMatchObject({ registry: "https://acme.example.test/" });
  expect(await settings(root, "left-pad")).toMatchObject({ registry: "https://all.example.test/" });
});

test("an _authToken for the registry's host is sent, read with ${VAR} expanded", async () => {
  const host = registryUrl().slice("http:".length);
  process.env["FIXTURE_TOKEN"] = "secret";
  try {
    const root = await application({
      ".npmrc": `registry=${registryUrl()}\n${host}:_authToken=\${FIXTURE_TOKEN}\n`,
    });
    const result = await cli(root, "service", "info", "@acme/private@1.6.0");
    expect(result.code, result.output).toBe(0);
    expect(requests.every((request) => request.authorization === "Bearer secret")).toBe(true);
  } finally {
    delete process.env["FIXTURE_TOKEN"];
  }
});

test("without the token the registry's answer is printed", async () => {
  const result = await cli(await application(), "service", "info", "@acme/private@1.6.0");
  expect(result.code).toBe(1);
  expect(result.output).toContain("RELKIT_SERVICE_REGISTRY_DENIED");
  expect(result.output).toContain(
    'answered 401 Unauthorized for @acme/private: {"error":"unauthorized"}',
  );
});

test("an .npmrc that cannot be read is not taken for an absent one", async () => {
  const root = await application();
  await rm(join(root, ".npmrc"));
  await mkdir(join(root, ".npmrc"));
  const result = await cli(root, "service", "info", "@acme/moyasar@1.6.0");
  expect(result.code).toBe(1);
  expect(result.output).toContain("RELKIT_FILE_KIND");
});

test(".npmrc lines: comments, quotes and spaces", () => {
  const text = '# note\n; other\nregistry = "https://a.test/"\n@x:registry=https://${HOST}/\nbad\n';
  expect(parseNpmrc(text, { HOST: "b.test" })).toEqual({
    registry: "https://a.test/",
    "@x:registry": "https://b.test/",
  });
});

test("the tarball reader finds a file below any top folder and misses an absent one", () => {
  const archive = tarball({ "dist/contract.json": { a: 1 }, "README.md": "x" });
  expect(tarballFileText(archive, "dist/contract.json")).toEqual(Option.some('{"a":1}'));
  expect(tarballFileText(archive, "README.md")).toEqual(Option.some('"x"'));
  expect(tarballFileText(archive, "dist/other.json")).toEqual(Option.none());
  expect(() => tarballFileText(new Uint8Array([1, 2, 3]), "x")).toThrow();
});
