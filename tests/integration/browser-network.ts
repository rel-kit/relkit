/** The network of a browser page in a test process: its cookies, its origin and its connections. */

/** Who the page's cookies sign in, and whether the page is online. */
export interface BrowserNetwork {
  /** Signs a user in with the cookie the fixture application reads, or out with null. */
  readonly signIn: (user: string | null) => void;
  /** How many requests the page sent to a path since the last sign-in. */
  readonly requests: (path: string) => number;
  /** Closes the open sockets and refuses every request. */
  readonly disconnect: () => void;
  readonly reconnect: () => void;
  /** Gives the process its own `fetch` and `WebSocket` back. */
  readonly restore: () => void;
}

/**
 * Gives `fetch` and `WebSocket` what a browser adds to them on a page of one origin.
 * @param origin - The page's origin, whose cookies it holds.
 * @returns The controls of the network.
 */
export function browserNetwork(origin: string): BrowserNetwork {
  const own = { fetch: globalThis.fetch, WebSocket: globalThis.WebSocket };
  const cookies = new Map<string, string>();
  const sockets = new Set<WebSocket>();
  const paths: string[] = [];
  let online = true;
  const headers = () => ({
    origin,
    cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; "),
  });

  const pageFetch = async (input: string | URL | Request, init?: RequestInit) => {
    const request = new Request(input, init);
    // A request with a cookie of its own is another browser's.
    if (request.headers.has("cookie")) return own.fetch(request);
    if (!online) throw new TypeError("Failed to fetch");
    paths.push(new URL(request.url).pathname);
    for (const [name, value] of Object.entries(headers())) request.headers.set(name, value);
    const response = await own.fetch(request);
    for (const cookie of response.headers.getSetCookie()) {
      const [name, value] = cookie.split(";")[0]!.split(/=(.*)/su);
      cookies.set(name!, value!);
    }
    return response;
  };
  class PageSocket extends own.WebSocket {
    constructor(url: string | URL, protocols?: string | string[]) {
      if (!online) throw new Error("The network is offline.");
      super(url, { headers: headers(), ...(protocols === undefined ? {} : { protocols }) });
      sockets.add(this);
    }
  }
  globalThis.fetch = Object.assign(pageFetch, { preconnect: () => undefined });
  globalThis.WebSocket = PageSocket as typeof WebSocket;

  return {
    signIn: (user) => {
      cookies.clear();
      paths.length = 0;
      if (user !== null) cookies.set("user", user);
    },
    requests: (path) => paths.filter((sent) => sent === path).length,
    disconnect: () => {
      online = false;
      for (const socket of sockets) socket.close();
      sockets.clear();
    },
    reconnect: () => {
      online = true;
    },
    restore: () => Object.assign(globalThis, own),
  };
}
