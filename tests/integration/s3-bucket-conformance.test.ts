/**
 * The S3 bucket provider passes the shared bucket conformance suite against a real MinIO, started
 * in Docker from the image the generated `compose.yaml` pins. MinIO itself must reject an upload
 * whose content type or length differs from what a signed URL was issued for. Opt in with
 * `RELKIT_TEST_DOCKER=1`; the container is removed afterwards.
 */
import { expect, test } from "bun:test";
import { createBucketsConformanceHarness } from "../../packages/testing/src/buckets-conformance.ts";
import { runConformance } from "../../packages/testing/src/conformance.ts";
import {
  createS3BucketProvider,
  type S3BucketOptions,
} from "../../integrations/packages/s3/src/runtime/index.ts";
import { startMinio } from "../fixtures/services/containers.ts";

const dockerTest = process.env.RELKIT_TEST_DOCKER === "1" ? test : test.skip;

dockerTest("the S3 provider passes bucket conformance on MinIO", { timeout: 300_000 }, async () => {
  const minio = startMinio();
  try {
    const connection: S3BucketOptions = {
      endpoint: minio.url,
      bucketName: minio.bucket,
      region: minio.region,
      credentials: minio.credentials,
      forcePathStyle: true,
    };
    const report = await runConformance(
      createBucketsConformanceHarness({
        create: () => createS3BucketProvider(connection),
        limited: (_prefix, policy) => createS3BucketProvider({ ...connection, ...policy }),
        failing: () => createS3BucketProvider({ ...connection, endpoint: "http://127.0.0.1:9" }),
      }),
    );
    const outcomes = Object.fromEntries(report.results.map((item) => [item.id, item.outcome]));
    console.log(JSON.stringify(outcomes));
    expect(report.results.filter((result) => result.outcome === "fail")).toEqual([]);
    expect(outcomes.policy).toBe("pass");
    expect(outcomes["signed-upload-limits"]).toBe("pass");

    // MinIO's own answers, for the record: a URL bound to image/png and 4 bytes.
    const provider = createS3BucketProvider(connection);
    const url = await provider.createWriteUrl!("probe/upload.png", undefined, {
      contentType: "image/png",
      contentLength: 4,
    });
    const put = async (type: string, size: number) => {
      const response = await fetch(url, {
        method: "PUT",
        headers: { "content-type": type },
        body: new Uint8Array(size),
      });
      return { status: response.status, body: (await response.text()).slice(0, 200) };
    };
    const wrongType = await put("application/x-msdownload", 4);
    const wrongLength = await put("image/png", 5);
    const declared = await put("image/png", 4);
    console.log(JSON.stringify({ wrongType, wrongLength, declared }));
    expect(wrongType.status).toBe(403);
    expect(wrongLength.status).toBeGreaterThanOrEqual(400);
    expect(declared.status).toBe(200);
    expect((await provider.head!("probe/upload.png"))?.contentType).toBe("image/png");
  } finally {
    minio.stop();
  }
});
