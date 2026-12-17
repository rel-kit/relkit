/**
 * A fixture registry for `relkit service diff`, `relkit service info` and the provenance warning
 * (design D28 to D30): an in-process HTTP server on `127.0.0.1:0` that serves the packument of
 * `@acme/moyasar` and tarballs built here, an application that imports it as `payments`, and the
 * package itself. Nothing reaches the network, and the user's `.npmrc` is never read.
 */
import { afterAll, afterEach, beforeAll } from "bun:test";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { runCli } from "../../packages/cli/src/main.ts";
import contract from "../compiler/fixtures/exported-service-library.contract.json";

/** The package's name. */
export const PACKAGE = "@acme/moyasar";

/** The installed contracts, as 1.5.0 builds them. */
export const BASE = withVersion(contract, "1.5.0");

/** Requests the registry received, with their `authorization` header. */
export const requests: { path: string; authorization: string | null }[] = [];

/** The contracts of each published version; 1.7.0's tarball has no contract. */
function published(): Record<string, Record<string, unknown> | undefined> {
  const moyasar = BASE.moyasar;
  const region = { name: "MOYASAR_REGION", required: true, sensitive: false, type: "string" };
  const refund = (member: { name: string }) => member.name !== "moyasar.refund";
  return {
    "1.5.0": BASE,
    "1.6.0": { moyasar: { ...moyasar, env: [...moyasar.env, region] } },
    "2.0.0": {
      moyasar: {
        ...moyasar,
        members: { ...moyasar.members, function: moyasar.members.function.filter(refund) },
      },
    },
    "1.7.0": undefined,
  };
}

let server: ReturnType<typeof Bun.serve> | undefined;
const roots: string[] = [];
const saved = { ...process.env };

/** The registry's URL, ending in `/`. */
export function registryUrl(): string {
  return `http://127.0.0.1:${server!.port}/`;
}

/** Starts the registry and keeps the user's npm settings out of the tests. */
export function useRegistry(): void {
  beforeAll(() => {
    server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: answer });
    for (const key of ["npm_config_registry", "NPM_CONFIG_REGISTRY", "npm_config_@acme:registry"])
      delete process.env[key];
    process.env["npm_config_userconfig"] = join(tmpdir(), "relkit-no-such-npmrc");
  });
  afterEach(async () => {
    requests.length = 0;
    for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
  });
  afterAll(() => {
    void server?.stop(true);
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  });
}

/** Serves packuments and tarballs; `@acme/private` needs the token `secret`. */
function answer(request: Request): Response {
  const path = new URL(request.url).pathname;
  const authorization = request.headers.get("authorization");
  requests.push({ path, authorization });
  if (path === "/@acme%2fbroken") return new Response("upstream down", { status: 500 });
  if (path === "/@acme%2fprivate" && authorization !== "Bearer secret")
    return new Response('{"error":"unauthorized"}', { status: 401 });
  if (path === "/@acme%2fmoyasar" || path === "/@acme%2fprivate") return Response.json(packument());
  const version = /^\/tarballs\/moyasar-(.+)\.tgz$/u.exec(path)?.[1];
  const contracts = version === undefined ? undefined : published()[version];
  if (version !== undefined && version in published())
    return new Response(
      tarball(contracts === undefined ? {} : { "dist/contract.json": contracts }),
    );
  return Response.json({ error: "Not found" }, { status: 404 });
}

/** The packument: every version, 1.6.0 with a provenance attestation. */
function packument() {
  const versions = Object.fromEntries(
    Object.keys(published()).map((version) => [
      version,
      {
        name: PACKAGE,
        version,
        dist: {
          tarball: `${registryUrl()}tarballs/moyasar-${version}.tgz`,
          ...(version === "1.6.0"
            ? { attestations: { url: "https://example.test/a", provenance: {} } }
            : {}),
        },
      },
    ]),
  );
  return { name: PACKAGE, "dist-tags": { latest: "2.0.0" }, versions };
}

/** A gzipped ustar archive with each file under `package/`. */
export function tarball(files: Readonly<Record<string, unknown>>): Uint8Array {
  const blocks: Uint8Array[] = [];
  for (const [path, value] of Object.entries(files)) {
    const body = new TextEncoder().encode(JSON.stringify(value));
    blocks.push(header(`package/${path}`, body.length), pad(body));
  }
  blocks.push(new Uint8Array(1024));
  return gzipSync(Buffer.concat(blocks));
}

/** One ustar header with its checksum. */
function header(name: string, size: number): Uint8Array {
  const block = new Uint8Array(512);
  const put = (offset: number, value: string) => block.set(new TextEncoder().encode(value), offset);
  put(0, name);
  put(100, "0000644\0");
  put(108, "0000000\0");
  put(116, "0000000\0");
  put(124, `${size.toString(8).padStart(11, "0")}\0`);
  put(136, "00000000000\0");
  put(148, "        ");
  put(156, "0");
  put(257, "ustar\u000000");
  put(
    148,
    `${block
      .reduce((sum, byte) => sum + byte, 0)
      .toString(8)
      .padStart(6, "0")}\0 `,
  );
  return block;
}

/** Pads a file's bytes to whole blocks. */
function pad(body: Uint8Array): Uint8Array {
  const padded = new Uint8Array(Math.ceil(body.length / 512) * 512);
  padded.set(body);
  return padded;
}

/** A graph where `orders.refundOrder` lists `payments.refund` and `payments.rates` uses `requests`. */
export const GRAPH = {
  nodes: [
    { id: "payments", kind: "service" },
    member("function", "refund"),
    member("function", "createPayment"),
    { ...member("cache", "rates"), profile: "requests" },
    {
      id: "orders.refundOrder",
      kind: "function",
      domainId: "orders",
      dependencies: { functions: ["payments.refund"] },
    },
  ],
  edges: [],
};

/** An imported member's graph node. */
function member(kind: string, word: string) {
  const id = `payments.${word}`;
  const provenance = { package: PACKAGE, version: "1.5.0", export: "moyasar" };
  return {
    id,
    kind,
    domainId: "payments",
    import: { ...provenance, packageName: `moyasar.${word}` },
  };
}

/** Writes a project's files into a new folder, with `.npmrc` naming the fixture registry. */
export async function project(files: Readonly<Record<string, unknown>>): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "relkit-service-"));
  roots.push(root);
  const all = { ".npmrc": `registry=${registryUrl()}\n`, ...files };
  for (const [path, value] of Object.entries(all)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), typeof value === "string" ? value : JSON.stringify(value));
  }
  return root;
}

/** An application that imports the package as `payments`, with 1.5.0 installed. */
export function application(extra: Readonly<Record<string, unknown>> = {}): Promise<string> {
  return project({
    "package.json": { name: "shop", private: true },
    "src/services/payments/service.ts": `import { moyasar as card } from "${PACKAGE}";\nimport { importService } from "relkit/services";\n\nexport const payments = importService(card, { props: { sandbox: true } });\n`,
    [`node_modules/${PACKAGE}/package.json`]: { name: PACKAGE, version: "1.5.0" },
    [`node_modules/${PACKAGE}/dist/contract.json`]: BASE,
    ".relkit/generated/application.graph.json": GRAPH,
    ...extra,
  });
}

/** The package itself at 1.5.0, built. */
export function packageProject(): Promise<string> {
  return project({
    "package.json": { name: PACKAGE, version: "1.5.0" },
    "src/services/moyasar/export.ts": "export default {};\n",
    ".relkit/generated/contract.json": BASE,
  });
}

/** Runs the CLI on a project and returns its exit status and output. */
export async function cli(root: string, ...args: string[]) {
  const output: string[] = [];
  const code = await runCli([...args, "--project-root", root], {
    io: { stdout: (line) => output.push(line), stderr: (line) => output.push(line) },
    installSignalHandlers: false,
  });
  return { code, output: output.join("\n") };
}

/** Every file under a folder with its text, to show a command wrote nothing. */
export async function files(root: string): Promise<Record<string, string>> {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  const found: Record<string, string> = {};
  for (const entry of entries.filter((item) => item.isFile())) {
    const path = join(entry.parentPath, entry.name);
    found[path.slice(root.length + 1)] = await readFile(path, "utf8");
  }
  return found;
}

/** The fixture contract with an entity, an event and a prop description, at a version. */
function withVersion(value: typeof contract, version: string) {
  const field = { nullable: false, unique: false, primary: false, index: false };
  const fields = [
    { ...field, name: "id", kind: "string", column: "id", primary: true },
    { ...field, name: "amount", kind: "number", column: "amount" },
  ];
  const payment = { name: "Payment", table: "payments", key: "payments", fields };
  const props = value.moyasar.props;
  const currency = { ...props.properties.currency, description: "ISO currency code" };
  return {
    moyasar: {
      ...value.moyasar,
      package: { ...value.moyasar.package, version },
      props: { ...props, properties: { ...props.properties, currency } },
      members: { ...value.moyasar.members, event: [{ name: "moyasar.paid" }] },
      entities: [{ ...payment, indexes: [], uniques: [], relations: [] }],
    },
  };
}
