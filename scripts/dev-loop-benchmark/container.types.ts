/**
 * Shapes of a development-loop measurement in the reference container: the limits it asks
 * Docker for, what the container's control group says was enforced, the load of the host
 * before each run, and the measurement of three runs judged by their median.
 */
import type {
  BenchmarkHost,
  BudgetViolation,
  SizeBudget,
  SizeMeasurement,
} from "./benchmark.types.js";

/** The limits a measuring container is started with. */
export interface ContainerLimits {
  /** CPUs of CPU time per period (`--cpus`). */
  readonly cpus: number;
  /** Cores the container may run on (`--cpuset-cpus`), as a cpuset list such as `0-3`. */
  readonly cpuset: string;
  /** Memory limit in bytes (`--memory`, with an equal `--memory-swap`: no swap). */
  readonly memoryBytes: number;
  /** Read and write limit on the device that holds the benchmark's volume, bytes per second. */
  readonly diskBytesPerSecond: number;
}

/** The limits as the measuring container read them back from its own control group. */
export interface LimitReadback {
  /** `cgroup.controllers` exists, so the container sees a cgroup v2 hierarchy. */
  readonly cgroupV2: boolean;
  /** `cpu.max`, for example `400000 100000`. */
  readonly cpuMax: string | undefined;
  /** `cpuset.cpus.effective`, for example `0-3`. */
  readonly cpusetEffective: string | undefined;
  /** CPUs the scheduler offers the container (`nproc`). */
  readonly onlineCpus: number;
  /** `memory.max`, a byte count or `max`. */
  readonly memoryMax: string | undefined;
  /** `memory.swap.max`, a byte count or `max`. */
  readonly memorySwapMax: string | undefined;
  /** `MemTotal` of the kernel that runs the container, in bytes. */
  readonly kernelMemoryBytes: number;
  /** Every line of `io.max`. */
  readonly ioMax: readonly string[];
  /** `major:minor` of the filesystem that holds the benchmark's checkout. */
  readonly volumeDevice: string | undefined;
  /** `major:minor` of the whole disk under that filesystem, which `io.max` names. */
  readonly volumeDisk: string | undefined;
  /** CPU time the container's control group used until the readback (`cpu.stat`), seconds. */
  readonly cpuUsageSeconds?: number;
}

/** A 1-, 5- and 15-minute load average and the CPUs it is shared by. */
export interface LoadSample {
  readonly load1: number;
  readonly load5: number;
  readonly load15: number;
  readonly cpus: number;
}

/** Load of the machine and of the kernel that runs the containers (Docker's VM on macOS). */
export interface HostLoad {
  readonly at: string;
  readonly host: LoadSample;
  readonly engine: LoadSample;
}

/** What the machine did while a run measured. */
export interface HostActivity {
  readonly wallSeconds: number;
  readonly machineCpus: number;
  /** Busy CPU time of the whole machine during the run. */
  readonly hostCpuSeconds: number;
  /** CPU time of the measuring container's control group. */
  readonly containerCpuSeconds: number;
  /** Average CPUs used by everything but the container during the run. */
  readonly otherCpus: number;
  /** Bytes the machine swapped out during the run. */
  readonly swapOutBytes: number;
}

/** One run of the benchmark in the reference container. */
export interface ContainerRun {
  readonly run: number;
  /** Load before the run, the one that is judged. */
  readonly loadBefore: HostLoad;
  /** Load after the run, recorded only. */
  readonly loadAfter: HostLoad;
  /** What the machine did during the run, which is judged too. */
  readonly activity: HostActivity;
  readonly readback: LimitReadback;
  /** The host as the process inside the container sees it. */
  readonly containerHost: BenchmarkHost;
  readonly sizes: readonly SizeMeasurement[];
  /** Why this run is invalid; empty when every limit was enforced and the host was quiet. */
  readonly problems: readonly string[];
}

/** The Docker engine that ran the containers. */
export interface ContainerEngine {
  readonly version: string;
  readonly os: string;
  readonly kernel: string;
  readonly cpus: number;
  readonly memoryBytes: number;
  readonly cgroupVersion: string;
}

/** How the measuring containers were set up. */
export interface ContainerSetup {
  /** Repository path of the container definition. */
  readonly definition: string;
  readonly image: string;
  readonly engine: ContainerEngine;
  readonly limits: ContainerLimits;
  /** Device the disk limit was applied to, for example `/dev/vda`. */
  readonly device: string;
  /** A run is invalid when a 1-minute load per CPU above this was measured before it. */
  readonly maxLoadPerCpu: number;
}

/** A measurement: three runs in the reference container, judged by their median. */
export interface ContainerReport {
  readonly protocol: "relkit.dev-loop-benchmark";
  readonly version: 2;
  readonly createdAt: string;
  readonly commit: string | undefined;
  /** What was measured: the checkout, or a release measured beside it for comparison. */
  readonly subject: string;
  readonly host: BenchmarkHost;
  readonly container: ContainerSetup;
  readonly runs: readonly ContainerRun[];
  /** Per size, the median over the runs of each value; the median run's samples. */
  readonly sizes: readonly SizeMeasurement[];
  readonly budgets: readonly SizeBudget[];
  readonly violations: readonly BudgetViolation[];
  readonly passed: boolean;
  /** True when every run is valid; the budget check refuses an invalid report. */
  readonly valid: boolean;
  readonly problems: readonly string[];
}
