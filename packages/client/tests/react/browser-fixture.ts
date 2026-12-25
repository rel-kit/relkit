/**
 * The few browser globals React DOM and TanStack Query read, so hooks run without a DOM library.
 * Import this file first: TanStack Query decides once, on import, whether it runs in a browser.
 */
const scope = globalThis as unknown as Record<string, unknown>;
const events = new EventTarget();

/** The page's event target; dispatch `online` or `visibilitychange` on it. */
export const page = Object.assign(new EventTarget(), {
  visibilityState: "visible",
  activeElement: null,
  nodeType: 9,
});

const globals: Readonly<Record<string, unknown>> = {
  window: globalThis,
  document: page,
  addEventListener: events.addEventListener.bind(events),
  removeEventListener: events.removeEventListener.bind(events),
  dispatchEvent: events.dispatchEvent.bind(events),
  HTMLIFrameElement: class {},
  IS_REACT_ACT_ENVIRONMENT: true,
};
const before = Object.fromEntries(Object.keys(globals).map((name) => [name, scope[name]]));
Object.assign(scope, globals);

/** Takes the browser globals away again, for a process that goes on with other tests. */
export function leaveBrowser(): void {
  for (const [name, value] of Object.entries(before))
    if (value === undefined) delete scope[name];
    else scope[name] = value;
}

/**
 * Supplies the one element a React root needs when every component renders nothing.
 * @returns An element that React DOM accepts as a container.
 */
export function container(): Element {
  return Object.assign(new EventTarget(), {
    nodeType: 1,
    tagName: "DIV",
    ownerDocument: page,
    textContent: "",
  }) as unknown as Element;
}
