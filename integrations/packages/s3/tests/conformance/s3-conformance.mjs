// S3 bucket conformance for one runtime: run by `bun` and by `node` against MinIO, which it starts
// in Docker from the image `relkit docker` pins. Plain JavaScript importing the built package, so the
// provider uses the runtime's own `fetch` and crypto. It runs the published bucket suite, and checks
// that MinIO itself refuses an upload outside what a signed URL was issued for.
import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { createS3BucketProvider } from "@relkit/s3/runtime";
import { assertConformance, runConformance } from "@relkit/testing/conformance";
import { createBucketsConformanceHarness } from "@relkit/testing/buckets-conformance";

// The MinIO image of the generated `compose.yaml`; each folder under /data is a bucket.
const MINIO_IMAGE =
  "ghcr.io/teableio/minio@sha256:a1ea29fa28355559ef137d71fc570e508a214ec84ff8083e39bc5428980b015e";
const BUCKET = "relkit";

const runtime =
  typeof process.versions.bun === "string"
    ? `bun ${process.versions.bun}`
    : `node ${process.versions.node}`;

/**
 * Runs one docker command.
 * @param args - Arguments. @returns Its trimmed output.
 */
function docker(...args) {
  const result = spawnSync("docker", args, { encoding: "utf8" });
  if (result.status !== 0) throw new Error(`docker ${args[0]}: ${result.stderr}`);
  return result.stdout.trim();
}

const secrets = { accessKeyId: "relkit-conformance", secretAccessKey: randomUUID() };
const container = docker(
  ...["run", "--detach", "--publish", "127.0.0.1::9000"],
  ...["--env", `MINIO_ROOT_USER=${secrets.accessKeyId}`],
  ...["--env", `MINIO_ROOT_PASSWORD=${secrets.secretAccessKey}`],
  ...["--entrypoint", "sh", MINIO_IMAGE],
  ...["-c", `mkdir -p /data/${BUCKET} && minio server /data`],
);
try {
  const api = Number(docker("port", container, "9000/tcp").split("\n")[0].split(":").at(-1));
  for (let attempt = 0; ; attempt += 1) {
    // Its health check passes before its S3 API is up, which answers 503 until then. Once up, the
    // API refuses this unsigned request.
    const ready = await fetch(`http://127.0.0.1:${api}/${BUCKET}/ready`).then(
      (response) => response.status === 403,
      () => false,
    );
    if (ready) break;
    assert.ok(attempt < 240, "MinIO did not start");
    await sleep(250);
  }
  const connection = {
    ...{ endpoint: `http://127.0.0.1:${api}`, bucketName: BUCKET, region: "us-east-1" },
    forcePathStyle: true,
    credentials: secrets,
  };
  const report = await runConformance(
    createBucketsConformanceHarness({
      create: () => createS3BucketProvider(connection),
      limited: (_prefix, policy) => createS3BucketProvider({ ...connection, ...policy }),
      failing: () => createS3BucketProvider({ ...connection, endpoint: "http://127.0.0.1:9" }),
    }),
  );
  console.log(
    `${report.suite}: ${report.results.map((result) => `${result.id}=${result.outcome}`).join(" ")}`,
  );
  assertConformance(report);
  // The provider holds no connection, so it has nothing to close; every other case runs.
  const skipped = report.results.filter((result) => result.outcome === "skip");
  assert.deepEqual(
    skipped.map((result) => result.id),
    ["closed"],
  );

  const provider = createS3BucketProvider(connection);
  const url = await provider.createWriteUrl("probe/upload.png", undefined, {
    contentType: "image/png",
    contentLength: 4,
  });
  const put = async (type, size) =>
    (
      await fetch(url, {
        method: "PUT",
        headers: { "content-type": type },
        body: new Uint8Array(size),
      })
    ).status;
  assert.equal(await put("application/x-msdownload", 4), 403);
  assert.ok((await put("image/png", 5)) >= 400);
  assert.equal(await put("image/png", 4), 200);
  assert.equal((await provider.head("probe/upload.png"))?.contentType, "image/png");
  console.log(`S3 conformance passed on ${runtime}`);
} finally {
  docker("rm", "--force", "--volumes", container);
}
