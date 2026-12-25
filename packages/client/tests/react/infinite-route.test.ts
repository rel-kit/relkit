import { renderHook } from "./hook-fixture.js";
import { afterEach, expect, it, vi } from "vitest";
import { act } from "react";
import { useInfiniteRoute, useRoute } from "../../src/react/finite-hooks.js";
import { relkitKey } from "../../src/react/keys.js";
import { useRelkitClient } from "../../src/react/context.js";
import { backend, fixtureApi, type FixtureRoute } from "./backend-fixture.js";
import { until } from "./until-fixture.js";

interface SearchInput {
  readonly status: string;
  readonly cursor?: string;
}

interface SearchPage {
  readonly orders: readonly string[];
  readonly nextCursor: string | null;
}

const api = fixtureApi<{
  readonly orders: { readonly search: FixtureRoute<"query", SearchInput, SearchPage> };
}>();

const search = ({ status, cursor }: SearchInput): SearchPage => ({
  orders: [`${status}-${cursor ?? "first"}`],
  nextCursor: cursor === undefined ? "second" : null,
});

const useSearch = ({ status }: { readonly status: string }) =>
  useInfiniteRoute(api.orders.search, {
    input: (cursor: string | undefined) => ({
      status,
      ...(cursor === undefined ? {} : { cursor }),
    }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });

const orders = (result: ReturnType<typeof useSearch>) =>
  result.data?.pages.flatMap((page) => page.orders);

afterEach(() => vi.unstubAllGlobals());

it("keeps the pages of two filters of one route apart", async () => {
  backend({ queries: { "orders.search": search } });
  const hook = await renderHook(useSearch, { status: "open" });
  await until(() => expect(orders(hook.current())).toEqual(["open-first"]));
  await hook.render({ status: "paid" });
  await until(() => expect(orders(hook.current())).toEqual(["paid-first"]));
  await hook.render({ status: "open" });
  expect(orders(hook.current())).toEqual(["open-first"]);
  await hook.unmount();
});

it("loads the next page into the filter's own entry", async () => {
  backend({ queries: { "orders.search": search } });
  const hook = await renderHook(useSearch, { status: "open" });
  await until(() => expect(hook.current().hasNextPage).toBe(true));
  await act(() => hook.current().fetchNextPage());
  await until(() => expect(orders(hook.current())).toEqual(["open-first", "open-second"]));
  await hook.unmount();
});

it("still invalidates every filter with the key of the route alone", async () => {
  const { calls } = backend({ queries: { "orders.search": search } });
  const hook = await renderHook(
    (props: { readonly status: string }) => ({
      scope: useRelkitClient().scope,
      pages: useSearch(props),
    }),
    { status: "open" },
  );
  await until(() => expect(orders(hook.current().pages)).toEqual(["open-first"]));
  const queryKey = relkitKey(hook.current().scope!, "query", "orders.search");
  await act(() => hook.queryClient.invalidateQueries({ queryKey }));
  expect(calls).toHaveLength(2);
  await hook.unmount();
});

it("shares no entry with a single read of the same input", async () => {
  backend({ queries: { "orders.search": search } });
  const hook = await renderHook(
    (props: { readonly status: string }) => ({
      page: useRoute(api.orders.search, { input: props }),
      pages: useSearch(props),
    }),
    { status: "open" },
  );
  await until(() => {
    expect(hook.current().page.data?.orders).toEqual(["open-first"]);
    expect(orders(hook.current().pages)).toEqual(["open-first"]);
  });
  await hook.unmount();
});
