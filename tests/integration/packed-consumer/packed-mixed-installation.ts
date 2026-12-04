/** Audits the actual contained closure of the packed cache/realtime acceptance root. */
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Effect } from "effect";
import { consumerArtifacts } from "../../../scripts/consumer-artifacts.js";
import { inspectInstallation } from "../../../scripts/consumer-installation.js";
import { scaffoldNative } from "../../../scripts/scaffold-native.js";

/** Retains complete closure evidence before asserting required edges, candidate provenance and unrelated SDK absence. */
export const auditPackedMixedClosure = Effect.fn("PackedMixed.auditClosure")(function* (
  root: string,
  candidate: Effect.Success<ReturnType<typeof consumerArtifacts>>,
) {
  const installation = yield* inspectInstallation(root, { development: true });
  yield* scaffoldNative("packed.mixed.closure", () =>
    writeFile(join(root, "installation.json"), JSON.stringify(installation, null, 2)),
  );
  assert.deepEqual(installation.missing, []);
  for (const instance of installation.instances) {
    if (instance.name === "relkit" || instance.name.startsWith("@relkit/")) {
      assert.ok(
        candidate.tarballs.has(instance.name),
        `Unpacked first-party owner ${instance.name}`,
      );
      assert.equal(instance.version, candidate.manifests.get(instance.name)?.manifest.version);
    }
    assert.ok(
      !/^(?:@langchain\/|langchain$|langsmith$|deepagents$|@relkit\/(?:langchain|cli|otlp)$|@duckdb\/|next$|react(?:-dom)?$|@tanstack\/|@orpc\/tanstack-query$|better-auth$|drizzle-orm$|drizzle-kit$|pg$|postgres$|mysql2$|better-sqlite3$|sqlite3$|@libsql\/client$|ioredis$|inngest$|effect-mq$|@trigger\.dev\/sdk$|@sentry\/|@modelcontextprotocol\/|@ag-ui\/|@scalar\/)/.test(
        instance.name,
      ),
      `Unrelated SDK installed: ${instance.name}`,
    );
    assert.ok(
      !/^@opentelemetry\/(?:sdk|exporter)/.test(instance.name),
      `Unrelated telemetry SDK installed: ${instance.name}`,
    );
    assert.ok(!/^@(?:aws-sdk|smithy)\//.test(instance.name));
  }
  const expected = candidate.manifests.get("@relkit/redis")?.manifest.version;
  const instances = installation.instances.filter((instance) => instance.name === "@relkit/redis");
  assert.ok(instances.length > 0, "Missing selected native owner @relkit/redis");
  for (const instance of instances) assert.equal(instance.version, expected);
  return installation;
});
