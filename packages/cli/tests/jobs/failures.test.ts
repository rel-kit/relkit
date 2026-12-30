/** What a `relkit jobs` command says when its input, the server or the answer fails. */
import { afterEach, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ORPCError } from "@relkit/client";
import { JobsCommandError } from "../../src/commands/jobs-error.js";
import { triggerError, watchError } from "../../src/commands/jobs-rpc-support.js";
import { runCli } from "../../src/main.js";

const roots: string[] = [];
const port = process.env.PORT;

afterEach(async () => {
  if (port === undefined) {
    delete process.env.PORT;
  } else {
    process.env.PORT = port;
  }
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

async function project() {
  const root = await mkdtemp(join(tmpdir(), "relkit-jobs-failure-"));
  roots.push(root);
  await writeFile(join(root, "package.json"), '{"name":"app","private":true}');

  return root;
}

async function jobs(root: string, ...args: readonly string[]) {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const status = await runCli(["jobs", ...args, "--project-root", root], {
    cwd: root,
    installSignalHandlers: false,
    io: { stdout: (line) => stdout.push(line), stderr: (line) => stderr.push(line) },
  });

  return { status, stderr: stderr.join("\n") };
}

async function answering(answer: () => Response) {
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: answer });
  process.env.PORT = String(server.port);
  try {
    return await jobs(await project(), "capabilities");
  } finally {
    server.stop(true);
  }
}

const submission = { job: "mail.send", inputFile: "in.json", operationId: "op-1" };

test("an input file that is not JSON names the file and the mistake", async () => {
  const root = await project();
  await writeFile(join(root, "in.json"), "{ broken");
  const { status, stderr } = await jobs(
    root,
    "trigger",
    "--job",
    "mail.send",
    "--input-file",
    "in.json",
  );

  expect(status).toBe(1);
  expect(stderr).toContain("RELKIT_JOBS_INPUT_INVALID");
  expect(stderr).toContain("in.json is not valid JSON");
});

test("a success that is not JSON is a failure", async () => {
  const { status, stderr } = await answering(() => new Response("<html>"));

  expect(status).toBe(1);
  expect(stderr).toContain("RELKIT_JOBS_REQUEST_FAILED");
  expect(stderr).toContain("not JSON");
});

test("a refused request keeps what the server said", async () => {
  const { status, stderr } = await answering(() =>
    Response.json({ error: { code: "X_BUSY", message: "The queue is paused." } }, { status: 500 }),
  );

  expect(status).toBe(1);
  expect(stderr).toContain("Jobs service returned 500: The queue is paused.");
});

test("an error raised before anything was sent keeps its own code", () => {
  const local = new JobsCommandError("RELKIT_JOBS_USAGE", "Unknown job.");

  expect(triggerError(local, submission)).toBe(local);
});

test("a server that was never reached did not take the job", () => {
  const refused = Object.assign(new Error("connect ECONNREFUSED"), {
    code: "ECONNREFUSED",
    syscall: "connect",
    address: "127.0.0.1",
    port: 3000,
  });
  const error = triggerError(refused, submission);

  expect(error.code).toBe("RELKIT_JOBS_REQUEST_FAILED");
  expect(error.message).toContain("The job was not sent.");
});

test("a job the server refused is not of unknown outcome", () => {
  const error = triggerError(
    new ORPCError("BAD_REQUEST", { message: "Input is invalid." }),
    submission,
  );

  expect(error).toMatchObject({
    code: "RELKIT_JOBS_REQUEST_FAILED",
    message: "The server refused the job: Input is invalid.",
  });
});

test("an answer that was lost asks for the same operation again", () => {
  const error = triggerError(new Error("socket closed"), { ...submission, idempotencyKey: "k-1" });

  expect(error.code).toBe("RELKIT_JOB_SUBMISSION_UNKNOWN");
  expect(error.message).toContain("socket closed");
  expect(error.failure?.fix?.command).toBe(
    "relkit jobs trigger --job mail.send --input-file in.json --operation-id op-1 --idempotency-key k-1",
  );
});

test("a job for later is sent again for the same time, from any folder", () => {
  const error = triggerError(new Error("socket closed"), {
    ...submission,
    inputFile: "my input.json",
    delay: "1d",
    projectRoot: "/srv/it's",
  });

  expect(error.failure?.fix?.command).toBe(
    "relkit jobs trigger --job mail.send --input-file 'my input.json' --operation-id op-1 --delay 1d --project-root '/srv/it'\\''s'",
  );
});

test("a refused watch is not a lost one", () => {
  const error = watchError(new ORPCError("NOT_FOUND", { message: "No such run." }), "run-1");

  expect(error.message).toBe("The server refused the watch of run run-1: No such run.");
  expect(error.failure).toMatchObject({ found: "NOT_FOUND" });
});

test("a watch that was lost says that this does not stop the run", () => {
  const error = watchError(new Error("socket closed"), "run-1");

  expect(error.message).toContain("does not stop the run");
  expect(error.failure?.fix?.command).toBe("relkit jobs runs watch --run-id run-1");
});
