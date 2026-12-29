/**
 * Reads pdfcn blocks at the revision the CLI records, never the latest: the built registry is
 * committed in the pdfcn repository, so a commit serves a fixed copy. An item and its
 * `registryDependencies` are plain JSON, fetched here without the shadcn CLI.
 */

import { Effect, Schema } from "effect";
import { ADD_FAILURE_CODES, AddScaffoldError } from "create-relkit/add-types";
import { domainError } from "create-relkit/generator-errors";
import { causeOf, createFailure, systemFailure } from "relkit/diagnostics/failure";
import { PDF_BLOCK_SOURCE } from "./template-engines.js";

/** The blocks `relkit add pdf-block` offers; a test renders each at the recorded revision. */
export const PDF_BLOCKS = Object.freeze([
  "event-agenda",
  "event-ticket",
  "gift-certificate",
  "invoice-classic",
  "invoice-consultant",
  "invoice-corporate",
  "invoice-creative",
  "invoice-minimal",
  "invoice-modern",
  "lesson-plan",
  "medical-intake-form",
  "meeting-minutes",
  "packing-slip",
  "press-release",
  "report-financial",
  "report-marketing",
  "report-operations",
  "report-security",
  "shipping-label",
  "work-order",
] as const);

/** One file of a registry item, with the path the registry would write it to. */
const RegistryFile = Schema.Struct({ target: Schema.String, content: Schema.String });
/** The fields of a registry item the CLI reads. */
const RegistryItem = Schema.Struct({
  name: Schema.String,
  registryDependencies: Schema.optionalKey(Schema.Array(Schema.String)),
  dependencies: Schema.optionalKey(Schema.Array(Schema.String)),
  files: Schema.Array(RegistryFile),
});

/** A registry file the CLI writes. */
export type PdfcnFile = Schema.Schema.Type<typeof RegistryFile>;

/** A block's files and the npm packages its items list. */
export interface PdfcnBlock {
  readonly files: readonly PdfcnFile[];
  readonly packages: readonly string[];
}

/**
 * Names the address of one item at the recorded commit.
 * @param item - The item, such as `@pdfcn/takumi/invoice-minimal` or `@pdfcn/theme-professional`.
 * @returns The address of its JSON.
 */
export function pdfcnItemUrl(item: string): string {
  const path = item.replace(/^@pdfcn\//, "");
  return `https://raw.githubusercontent.com/${PDF_BLOCK_SOURCE.repository}/${PDF_BLOCK_SOURCE.commit}/apps/web/public/r/${path}.json`;
}

/**
 * Fetches a block and every item it depends on, each once.
 * @param block - The block name, such as `invoice-minimal`.
 * @returns Every file of the block and its dependencies, in fetch order, and the npm packages
 *   the items list.
 */
export const fetchPdfcnBlockEffect = Effect.fn("Scaffold.fetchPdfcnBlock")(function* (
  block: string,
) {
  const queue = [`@pdfcn/takumi/${block}`];
  const seen = new Set<string>();
  const files: PdfcnFile[] = [];
  const packages = new Set<string>();
  while (queue.length > 0) {
    const item = queue.shift()!;
    if (seen.has(item)) continue;
    seen.add(item);
    const value = yield* fetchItemEffect(block, item);
    files.push(...value.files);
    for (const name of value.dependencies ?? []) packages.add(name);
    queue.push(...(value.registryDependencies ?? []));
  }
  return { files, packages: [...packages] } satisfies PdfcnBlock;
});

/** A registry that has not answered by now will not. */
const REQUEST_LIMIT = "15 seconds";

/**
 * Fetches and decodes one item.
 * @param block - The block the command adds, named in a failure.
 * @param item - The item to fetch.
 * @returns The decoded item.
 */
const fetchItemEffect = Effect.fn("Scaffold.fetchPdfcnItem")(function* (
  block: string,
  item: string,
) {
  const url = pdfcnItemUrl(item);
  const what = `Could not read the pdfcn block ${block} from ${url}`;
  const response = yield* Effect.tryPromise({
    try: async (signal) => {
      const answer = await globalThis.fetch(url, { signal });

      return { ok: answer.ok, status: answer.status, text: await answer.text() };
    },
    catch: (cause) => registryFailure(`${what}.`, cause),
  }).pipe(
    Effect.timeoutOrElse({
      duration: REQUEST_LIMIT,
      orElse: () =>
        Effect.fail(
          registryFailure(`${what}: the registry did not answer within ${REQUEST_LIMIT}.`),
        ),
    }),
  );
  if (!response.ok) {
    return yield* Effect.fail(
      registryFailure(`${what}: the registry answered ${response.status}.`),
    );
  }

  return yield* Effect.try({
    try: () => Schema.decodeUnknownSync(RegistryItem)(JSON.parse(response.text)),
    catch: (cause) =>
      registryFailure(`${what}: the item is not valid JSON of the expected shape.`, cause),
  });
});

/** Names what could not be read, with what was thrown as its cause. */
function registryFailure(message: string, thrown?: unknown) {
  const code = ADD_FAILURE_CODES.pdfBlockRegistry;
  // Under Node, `fetch` says only that it failed; its cause has the reason, such as a certificate.
  const reason = thrown instanceof TypeError && thrown.cause !== undefined ? thrown.cause : thrown;
  const causes =
    thrown === undefined ? {} : { causes: [systemFailure(thrown) ?? causeOf(reason, code)] };

  return domainError(
    new AddScaffoldError(code, message, createFailure({ code, message, ...causes })),
  );
}
