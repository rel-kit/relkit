/**
 * `bun scripts/benchmark-dev-loop.ts --container`: measures the checkout in the reference
 * container, and optionally a release beside it on the same host for the regression check.
 * Each subject is copied onto its own named volume and built there; then the runs alternate
 * between the subjects, each started only once the host is quiet, in a container with every
 * limit. A run reads its limits back from the control group; the report keeps every run.
 */
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { benchmarkHost } from "./host.js";
import { REFERENCE_LIMITS } from "./container-limits.js";
import { machineLoad, MAX_LOAD_PER_CPU, quietLoad } from "./host-load.js";
import { measurementReport, runProblems } from "./measurement.js";
import { hostActivity, hostCounters } from "./host-activity.js";
import {
  buildImage,
  CONTAINER_DEFINITION,
  engineInfo,
  engineLoad,
  fillVolume,
  prepareVolume,
  run,
  runBenchmark,
  volumeDevice,
} from "./container-docker.js";
import type { DevLoopReport } from "./benchmark.types.js";
import type {
  ContainerReport,
  ContainerRun,
  ContainerSetup,
  HostLoad,
  LimitReadback,
} from "./container.types.js";

/** Options of a container measurement. */
export interface ContainerModeOptions {
  readonly root: string;
  readonly runs: number;
  readonly benchmarkArguments: readonly string[];
  /** A release to measure beside the checkout, with the same arguments and procedure. */
  readonly baselineRef?: string;
  readonly loadWaitMs: number;
}

/** One tree being measured. */
interface Subject {
  readonly name: string;
  readonly commit: string | undefined;
  readonly volume: string;
  readonly runs: ContainerRun[];
}

/** A run's report as the benchmark inside the container writes it. */
type InnerReport = DevLoopReport & { readonly readback: LimitReadback };

/**
 * Resolves the release before the checkout.
 * @param root - Repository root.
 * @returns The highest `v*` tag in the checkout's history that does not point at it.
 */
export function previousRelease(root: string): string {
  const tags = run(
    [
      "git",
      "tag",
      "--list",
      "v[0-9]*",
      "--merged",
      "HEAD",
      "--no-contains",
      "HEAD",
      "--sort=-v:refname",
    ],
    { cwd: root },
  )
    .split("\n")
    .filter((tag) => tag !== "");
  if (tags[0] === undefined) throw new Error("No release tag in the checkout's history.");
  return tags[0];
}

/**
 * Writes a tar of the checkout's tracked files as they are on disk; untracked files are left out.
 * @param root - Repository root.
 * @param scratch - Directory for the file list.
 * @param paths - Limit to these paths.
 * @returns Shell command printing the tar.
 */
function checkoutTar(root: string, scratch: string, paths: readonly string[] = []): string {
  const listed = run(["git", "ls-files", "-z", "--cached", "--", ...paths], { cwd: root });
  const files = [...new Set(listed.split("\0"))].filter(
    (file) => file !== "" && existsSync(join(root, file)),
  );
  const list = join(scratch, `files-${paths.length}.txt`);
  writeFileSync(list, files.join("\0"));
  return `COPYFILE_DISABLE=1 tar --no-xattrs --null -T '${list}' -cf -`;
}

/**
 * Measures the checkout, and the baseline release when asked, in the reference container.
 * @param options - Runs, arguments and the baseline.
 * @param log - Progress output.
 * @returns The checkout's report and the baseline's, if measured.
 */
export async function runContainerMode(
  options: ContainerModeOptions,
  log: (line: string) => void = (line) => console.error(line),
): Promise<{ readonly checkout: ContainerReport; readonly baseline?: ContainerReport }> {
  const { root } = options;
  const scratch = mkdtempSync(join(tmpdir(), "relkit-dev-loop-container-"));
  const engine = engineInfo();
  const image = buildImage(root);
  const tag = image.split(" ")[0]!;
  const head = run(["git", "rev-parse", "HEAD"], { cwd: root }).trim();
  const dirty =
    run(["git", "status", "--porcelain", "--untracked-files=no"], { cwd: root }).trim() !== "";
  const suffix = `${process.pid}-${Date.now().toString(36)}`;
  const subjects: Subject[] = [
    {
      name: dirty ? "checkout with uncommitted changes" : "checkout",
      commit: process.env.GITHUB_SHA ?? head,
      volume: `relkit-dev-loop-checkout-${suffix}`,
      runs: [],
    },
  ];
  if (options.baselineRef !== undefined)
    subjects.push({
      name: `release ${options.baselineRef}, measured with the checkout's benchmark scripts`,
      commit: run(["git", "rev-parse", `${options.baselineRef}^{commit}`], { cwd: root }).trim(),
      volume: `relkit-dev-loop-baseline-${suffix}`,
      runs: [],
    });
  try {
    for (const subject of subjects) {
      log(`Preparing ${subject.name} on volume ${subject.volume}.`);
      const tars =
        subject === subjects[0]
          ? [checkoutTar(root, scratch)]
          : [
              `git archive --format=tar '${subject.commit}'`,
              checkoutTar(root, scratch, [
                "scripts/benchmark-dev-loop.ts",
                "scripts/dev-loop-benchmark",
              ]),
            ];
      fillVolume(subject.volume, tag, tars, root);
      prepareVolume(subject.volume, tag, REFERENCE_LIMITS);
    }
    const device = volumeDevice(subjects[0]!.volume, tag);
    const container: ContainerSetup = {
      definition: CONTAINER_DEFINITION,
      image,
      engine,
      limits: REFERENCE_LIMITS,
      device,
      maxLoadPerCpu: MAX_LOAD_PER_CPU,
    };
    for (let index = 1; index <= options.runs; index += 1)
      for (const subject of subjects) {
        const loadBefore = await quietLoad(() => engineLoad(tag), options.loadWaitMs, log);
        log(`Run ${index} of ${subject.name}.`);
        const before = hostCounters();
        const inner = JSON.parse(
          runBenchmark(subject.volume, tag, REFERENCE_LIMITS, device, options.benchmarkArguments),
        ) as InnerReport;
        const activity = hostActivity(before, hostCounters(), inner.readback.cpuUsageSeconds ?? 0);
        const loadAfter: HostLoad = {
          at: new Date().toISOString(),
          host: machineLoad(),
          engine: engineLoad(tag),
        };
        subject.runs.push({
          run: index,
          loadBefore,
          loadAfter,
          activity,
          readback: inner.readback,
          containerHost: inner.host,
          sizes: inner.sizes,
          problems: runProblems({
            readback: inner.readback,
            loadBefore,
            activity,
            sizes: inner.sizes,
          }),
        });
      }
    const host = benchmarkHost();
    const [checkout, baseline] = subjects.map((subject) =>
      measurementReport({
        createdAt: new Date().toISOString(),
        commit: subject.commit,
        subject: subject.name,
        host,
        container,
        runs: subject.runs,
      }),
    );
    return { checkout: checkout!, ...(baseline === undefined ? {} : { baseline }) };
  } finally {
    for (const subject of subjects)
      Bun.spawnSync(["docker", "volume", "rm", "--force", subject.volume]);
    rmSync(scratch, { recursive: true, force: true });
  }
}
