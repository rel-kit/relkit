/**
 * `findMany` with `page`: one find of `perPage` rows at the page's offset and one count of every
 * row the filter selects, run together on the session. `perPage` is 20 by default and at most
 * 100; `page` is a whole number from 1; `page` with `limit` or `offset`, and `perPage` without
 * `page`, fail before any statement runs.
 */
import { databaseError } from "./database-errors.js";
import { readFilter } from "./repository-keys.js";
import { findOptions, toRow, type PlainRow, type ReadArgs } from "./repository.js";
import type { RepositoryBinding } from "./session.types.js";

/** The default and the largest `perPage`. */
const DEFAULT_PER_PAGE = 20;
const MAX_PER_PAGE = 100;

/** A page as the run time returns it. */
interface PageRecord {
  readonly rows: PlainRow[];
  readonly total: number;
  readonly page: number;
  readonly perPage: number;
  readonly lastPage: number;
  readonly nextPage: number | null;
}

/**
 * Validates the page props.
 * @param binding - The repository binding, for messages.
 * @param args - The read arguments.
 * @returns The page and the page size.
 * @throws DatabaseError `RELKIT_DB_PAGE`.
 */
function pageProps(
  binding: RepositoryBinding,
  args: ReadArgs,
): { readonly page: number; readonly perPage: number } {
  const name = binding.record.name;
  const fail = (message: string) =>
    databaseError("RELKIT_DB_PAGE", `${name} findMany ${message}`, name);
  if (args.page === undefined) throw fail("perPage needs page");
  if (args.limit !== undefined || args.offset !== undefined)
    throw fail("takes page or limit and offset, not both");
  if (!Number.isInteger(args.page) || args.page < 1)
    throw fail("page must be a whole number from 1");
  const perPage = args.perPage ?? DEFAULT_PER_PAGE;
  if (!Number.isInteger(perPage) || perPage < 1 || perPage > MAX_PER_PAGE)
    throw fail("perPage must be 1 to 100");
  return { page: args.page, perPage };
}

/**
 * Reads one page and the total.
 * @param binding - The entity and its session.
 * @param args - The read arguments with `page`.
 * @returns The page.
 */
export async function findPage(binding: RepositoryBinding, args: ReadArgs): Promise<PageRecord> {
  const { page, perPage } = pageProps(binding, args);
  const where = readFilter(args.where, binding.record.name);
  const [entities, total] = await binding.session.read((em) =>
    em.findAndCount(binding.schema, where, {
      ...findOptions(args, binding.filters),
      limit: perPage,
      offset: (page - 1) * perPage,
    }),
  );
  const lastPage = Math.max(1, Math.ceil(total / perPage));
  return {
    rows: entities.map((entity) => toRow(entity) as PlainRow),
    total,
    page,
    perPage,
    lastPage,
    nextPage: page < lastPage ? page + 1 : null,
  };
}
