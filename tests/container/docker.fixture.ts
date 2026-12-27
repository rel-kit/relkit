/** Small Docker and HTTP polling helpers shared by the production image tests. */

/**
 * Runs one Docker command with inherited output.
 * @param args - Docker arguments.
 * @returns Exit code.
 */
export async function docker(args: readonly string[]): Promise<number> {
  const child = Bun.spawn(["docker", ...args], { stdout: "ignore", stderr: "inherit" });
  return child.exited;
}

/**
 * Runs one Docker command and captures its standard output.
 * @param args - Docker arguments.
 * @returns Trimmed standard output.
 */
export async function dockerOutput(args: readonly string[]): Promise<string> {
  const child = Bun.spawn(["docker", ...args], { stdout: "pipe", stderr: "pipe" });
  const text = await new Response(child.stdout).text();
  await child.exited;
  return text.trim();
}

/**
 * Reads a container's combined log output.
 * @param name - Container name.
 * @returns Standard output and standard error.
 */
export async function containerLogs(name: string): Promise<string> {
  const child = Bun.spawn(["docker", "logs", name], { stdout: "pipe", stderr: "pipe" });
  const [out, err] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  await child.exited;
  return out + err;
}

/** Publishes the application's port on a free loopback port that Docker picks. */
export const PUBLISH_APP_PORT = ["--publish", "127.0.0.1::3000"] as const;

/**
 * Reads the host port Docker picked for a container started with `PUBLISH_APP_PORT`.
 * @param name - Running container.
 * @returns The port on 127.0.0.1.
 */
export async function appPort(name: string): Promise<number> {
  const address = await dockerOutput(["port", name, "3000/tcp"]);
  const port = Number(address.split(":").at(-1));
  if (!Number.isInteger(port) || port === 0)
    throw new Error(`${name} publishes no port: ${address}\n${await containerLogs(name)}`);
  return port;
}

/**
 * Polls a URL until it answers with the expected status.
 * @param url - Probe URL.
 * @param status - Expected status.
 * @param attempts - Half-second attempts; one minute by default.
 * @returns Whether the status was observed.
 */
export async function waitForStatus(url: string, status: number, attempts = 120): Promise<boolean> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const observed = await fetch(url).then(
      (response) => response.status,
      () => 0,
    );
    if (observed === status) return true;
    await Bun.sleep(500);
  }
  return false;
}
