import { container } from "./browser-fixture.js";
import { QueryClient } from "@tanstack/react-query";
import { act, createElement, StrictMode, type FunctionComponent, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { RelkitClientProvider, type RelkitClientProviderProps } from "../../src/react/context.js";

/** Who is signed in, where the backend is and how the tree renders. */
export interface HookOptions extends Pick<
  RelkitClientProviderProps,
  "baseUrl" | "queryClient" | "transport"
> {
  /** Ada's when left out; undefined for an application that passes none. */
  readonly identityKey?: string | null | undefined;
  readonly strict?: boolean;
  /** What provides the client in place of `RelkitClientProvider`. */
  readonly provider?: FunctionComponent<RelkitClientProviderProps>;
}

/** One rendered hook and the controls of its tree. */
export interface RenderedHook<Props, Result> {
  /** What every render returned, oldest first. */
  readonly renders: readonly Result[];
  readonly queryClient: QueryClient;
  readonly current: () => Result;
  readonly render: (props: Props, options?: HookOptions) => Promise<void>;
  readonly unmount: () => Promise<void>;
}

/** Changes the tree, in a test that lets React work on its own between its steps too. */
async function change(work: () => void): Promise<void> {
  const environment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: unknown };
  const before = environment.IS_REACT_ACT_ENVIRONMENT;
  environment.IS_REACT_ACT_ENVIRONMENT = true;
  await act(async () => work());
  environment.IS_REACT_ACT_ENVIRONMENT = before;
}

/**
 * Runs one hook inside the client provider, without a DOM.
 * @param hook - Calls the hook under test.
 * @param initial - Props of the first render.
 * @param options - Signed-in user, query client and strict mode.
 * @returns The hook's results and the controls of its tree.
 */
export async function renderHook<Props, Result>(
  hook: (props: Props) => Result,
  initial: Props,
  options: HookOptions = {},
): Promise<RenderedHook<Props, Result>> {
  const renders: Result[] = [];
  const queryClient =
    options.queryClient ?? new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Probe = ({ props }: { readonly props: Props }): ReactNode => {
    renders.push(hook(props));
    return null;
  };
  const root = createRoot(container());
  const render = async (props: Props, next: HookOptions = {}): Promise<void> => {
    const {
      strict = false,
      identityKey,
      provider = RelkitClientProvider,
      ...settings
    } = {
      identityKey: "ada",
      ...options,
      ...next,
    };
    const tree = createElement(provider, {
      baseUrl: "http://relkit.test",
      transport: "http-stream",
      ...(identityKey === undefined ? {} : { identityKey }),
      ...settings,
      queryClient,
      children: createElement(Probe, { props }),
    });
    await change(() => root.render(strict ? createElement(StrictMode, null, tree) : tree));
  };
  await render(initial);
  return {
    renders,
    queryClient,
    current: () => renders.at(-1)!,
    render,
    unmount: async () => {
      await change(() => root.unmount());
      queryClient.clear();
    },
  };
}
