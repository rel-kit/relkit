import "@relkit/pulumi";
import { defineApp, defineEnv } from "relkit/config";
import { aws } from "@relkit/aws";
import { s3 } from "@relkit/s3";

export default defineApp({
  env: defineEnv({}),
  storage: { receipts: aws(s3(), { versioning: true }) },
  deployment: { engine: "pulumi", host: "aws" },
});
