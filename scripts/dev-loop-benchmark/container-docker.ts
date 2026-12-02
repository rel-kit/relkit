/**
 * The Docker side of the reference container: builds the image from the definition in this
 * directory, copies a tree onto a named volume, installs and builds it there, finds the
 * device that holds the volume, and runs one benchmark in a container with the limits.
 * Every command runs synchronously and throws with its output when Docker fails, so a
 * measurement never continues on a half-prepared volume.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { dockerLimitArguments } from "./container-limits.js";
import { parseLoadavg } from "./host-load.js";
import type { ContainerEngine, ContainerLimits, LoadSample } from "./container.types.js";

/** Repository path of the container definition. */
export const CONTAINER_DEFINITION = "scripts/dev-loop-benchmark/Dockerfile";

/** Where a measuring container sees the checkout. */
export const CONTAINER_CHECKOUT = "/bench/relkit";

/**
 * Runs a command and returns its standard output.
 * @param command - Executable and arguments.
 * @param options - Working directory, and whether standard error streams to this process.
 * @returns Standard output.
 * @throws When the command exits non-zero.
 */
export function run(
  command: readonly string[],
  options: { readonly cwd?: string; readonly stream?: boolean } = {},
): string {
  const result = Bun.spawnSync([...command], {
    ...(options.cwd === undefined ? {} : { cwd: options.cwd }),
    stdout: "pipe",
    stderr: options.stream === true ? "inherit" : "pipe",
  });
  if (result.exitCode === 0) return result.stdout.toString();
  const output = `${result.stdout.toString()}${result.stderr?.toString() ?? ""}`;
  throw new Error(
    `${command.slice(0, 4).join(" ")} exited ${result.exitCode}: ${output.slice(-3_000)}`,
  );
}

/**
 * Describes the Docker engine.
 * @returns Version, OS, kernel, CPUs, memory and cgroup version.
 */
export function engineInfo(): ContainerEngine {
  const format =
    "{{.ServerVersion}}\t{{.OperatingSystem}}\t{{.KernelVersion}}\t{{.NCPU}}\t{{.MemTotal}}\t{{.CgroupVersion}}";
  const [version = "", os = "", kernel = "", cpus = "", memory = "", cgroup = ""] = run([
    "docker",
    "info",
    "--format",
    format,
  ])
    .trim()
    .split("\t");
  return {
    version,
    os,
    kernel,
    cpus: Number(cpus),
    memoryBytes: Number(memory),
    cgroupVersion: cgroup,
  };
}

/**
 * Builds the image, tagged by the definition's content.
 * @param root - Repository root.
 * @returns Image tag and ID.
 */
export function buildImage(root: string): string {
  const definition = join(root, CONTAINER_DEFINITION);
  const digest = createHash("sha256").update(readFileSync(definition)).digest("hex").slice(0, 12);
  const tag = `relkit-dev-loop-benchmark:${digest}`;
  run(["docker", "build", "--quiet", "--tag", tag, "--file", definition, dirname(definition)], {
    stream: true,
  });
  const id = run(["docker", "image", "inspect", "--format", "{{.Id}}", tag]).trim();
  return `${tag} (${id})`;
}

/**
 * Creates an empty named volume and fills it from tar streams, later ones over earlier ones.
 * @param volume - Volume name.
 * @param image - Image tag.
 * @param tarCommands - Shell pipelines that each write a tar to standard output.
 * @param cwd - Directory the pipelines run in.
 */
export function fillVolume(
  volume: string,
  image: string,
  tarCommands: readonly string[],
  cwd: string,
): void {
  run(["docker", "volume", "create", volume]);
  const extract = `docker run --rm -i --network none -v ${volume}:${CONTAINER_CHECKOUT} ${image} tar -x --no-same-owner -C ${CONTAINER_CHECKOUT}`;
  for (const tar of tarCommands)
    run(["bash", "-c", `set -euo pipefail; ${tar} | ${extract}`], { cwd });
}

/**
 * Installs dependencies, builds the packages the benchmark apps run on and warms the caches
 * with one short run, inside the CPU and memory limits but without the disk limit, which only
 * the measurement needs.
 * @param volume - Volume holding the tree.
 * @param image - Image tag.
 * @param limits - Container limits.
 */
export function prepareVolume(volume: string, image: string, limits: ContainerLimits): void {
  const build =
    "bun install --frozen-lockfile > /tmp/install.log 2>&1 || { tail -40 /tmp/install.log; exit 1; }; " +
    "bun x turbo run build --filter=./packages/* --filter=./integrations/* " +
    "--filter=./integrations/packages/* --concurrency=2 --output-logs=errors-only && " +
    // One short run fills the transpiler and compile caches on the volume, so every measured
    // run starts warm, as a developer's machine does.
    "bun scripts/benchmark-dev-loop.ts --sizes 10 --saves 2 " +
    "--output test-results/dev-loop-benchmark/warm-up.json > /tmp/warm-up.log 2>&1 " +
    "|| { tail -40 /tmp/warm-up.log; exit 1; }";
  run(
    [
      "docker",
      "run",
      "--rm",
      ...dockerLimitArguments(limits),
      "-v",
      `${volume}:${CONTAINER_CHECKOUT}`,
      image,
      "bash",
      "-c",
      build,
    ],
    { stream: true },
  );
}

/**
 * Finds the block device under a volume, as the Docker daemon names it.
 * @param volume - Volume name.
 * @param image - Image tag.
 * @returns Device path such as `/dev/vda`, `/dev/sda` or `/dev/dm-0`.
 */
export function volumeDevice(volume: string, image: string): string {
  const script =
    `d=$(awk '$5=="${CONTAINER_CHECKOUT}"{print $3}' /proc/self/mountinfo); ` +
    'p=$(readlink -f /sys/dev/block/$d); [ -e "$p/partition" ] && p=$(dirname "$p"); basename "$p"';
  const name = run([
    "docker",
    "run",
    "--rm",
    "--network",
    "none",
    "-v",
    `${volume}:${CONTAINER_CHECKOUT}`,
    image,
    "sh",
    "-c",
    script,
  ]).trim();
  if (!/^[\w-]+$/u.test(name)) throw new Error(`No block device found under ${volume}: ${name}`);
  return `/dev/${name}`;
}

/**
 * Reads the load of the kernel that runs the containers.
 * @param image - Image tag.
 * @returns Its 1-, 5- and 15-minute load and its CPUs.
 */
export function engineLoad(image: string): LoadSample {
  return parseLoadavg(
    run([
      "docker",
      "run",
      "--rm",
      "--network",
      "none",
      image,
      "sh",
      "-c",
      "cat /proc/loadavg; nproc",
    ]),
  );
}

/**
 * Runs the benchmark once in a container with every limit.
 * @param volume - Prepared volume.
 * @param image - Image tag.
 * @param limits - Container limits.
 * @param device - Device that holds the volume.
 * @param benchmarkArguments - Arguments for `scripts/benchmark-dev-loop.ts`.
 * @returns The run's report as JSON text.
 */
export function runBenchmark(
  volume: string,
  image: string,
  limits: ContainerLimits,
  device: string,
  benchmarkArguments: readonly string[],
): string {
  const output = `${CONTAINER_CHECKOUT}/test-results/dev-loop-benchmark/run.json`;
  const command = [
    "bun",
    "scripts/benchmark-dev-loop.ts",
    ...benchmarkArguments,
    "--output",
    output,
  ];
  return run(
    [
      "docker",
      "run",
      "--rm",
      ...dockerLimitArguments(limits, device),
      "-v",
      `${volume}:${CONTAINER_CHECKOUT}`,
      image,
      "bash",
      "-c",
      `${command.map((part) => `'${part}'`).join(" ")} >&2 && cat ${output}`,
    ],
    { stream: true },
  );
}
