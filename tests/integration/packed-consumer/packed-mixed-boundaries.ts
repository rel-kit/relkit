/** Runs the packed cache/realtime boundary against mandatory fresh artifacts. */
import assert from "node:assert/strict";
import { cp, mkdir, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import { Effect } from "effect";
import { consumerArtifacts } from "../../../scripts/consumer-artifacts.js";
import { preparePackedStorageConsumer } from "../../../scripts/prepare-packed-storage-consumer.js";
import { ScaffoldProcess, scaffoldProcessLayer } from "../../../scripts/scaffold-process.js";
import { scaffoldNative } from "../../../scripts/scaffold-native.js";
import { packedRedisEndpoint } from "./packed-redis-docker.js";
import { auditPackedMixedClosure } from "./packed-mixed-installation.js";

const repository = resolve(import.meta.dir, "../../..");

/** Copies only authored probes into the external root; executable imports remain public package specifiers. */
const copyProbe = Effect.fn("PackedMixed.copyProbe")((root: string, files: readonly string[]) =>
  scaffoldNative("packed.mixed.sources", () =>
    Promise.all(files.map((file) => cp(join(import.meta.dir, file), join(root, file)))),
  ),
);

/** Proves cache and realtime semantics before releasing the uniquely owned Redis container. */
const runPackedRedis = Effect.fn("PackedMixed.redis")(
  function* (artifacts: string, root: string) {
    yield* preparePackedStorageConsumer(artifacts, root, [
      "redis",
      "compiler",
      "engine",
      "realtime",
    ]);
    const candidate = yield* consumerArtifacts(repository, root, artifacts);
    yield* auditPackedMixedClosure(root, candidate);
    yield* copyProbe(root, ["packed-mixed-redis.fixture.ts"]);
    const url = yield* packedRedisEndpoint(root);
    const runner = yield* ScaffoldProcess;
    const output = yield* runner.run({ cwd: root, args: ["packed-mixed-redis.fixture.ts", url] });
    yield* scaffoldNative("packed.redis.result", () =>
      writeFile(join(root, "behavior.log"), output),
    );
    return JSON.parse(output.trim().split("\n").at(-1) ?? "null") as unknown;
  },
  (effect) => effect.pipe(Effect.scoped, Effect.timeout("3 minutes")),
);

/** Retains the consumer source, manifest, lock, native observations and failed root for the gate owner. */
export const runPackedMixedBoundaries = Effect.fn("PackedMixed.acceptance")(function* (
  artifacts: string,
  output: string,
) {
  const location = relative(repository, output);
  assert.ok(
    location === ".." || location.startsWith("../") || isAbsolute(location),
    "Packed output must be outside the repository",
  );
  const redis = join(output, "redis");
  yield* scaffoldNative("packed.mixed.output", () => mkdir(output));
  yield* scaffoldNative("packed.mixed.roots", () => mkdir(redis));
  const mixed = yield* runPackedRedis(artifacts, redis);
  const report = { artifacts, redis: mixed };
  yield* scaffoldNative("packed.mixed.report", () =>
    writeFile(join(output, "report.json"), JSON.stringify(report, null, 2)),
  );
  return report;
});

if (import.meta.main) {
  const [artifacts, output] = process.argv.slice(2);
  assert.ok(
    artifacts && output,
    "Usage: packed-mixed-boundaries.ts <fresh-candidates> <external-output>",
  );
  const report = await Effect.runPromise(
    runPackedMixedBoundaries(resolve(artifacts), resolve(output)).pipe(
      Effect.provide(scaffoldProcessLayer),
      Effect.scoped,
    ),
  );
  process.stdout.write(JSON.stringify(report) + "\n");
}
