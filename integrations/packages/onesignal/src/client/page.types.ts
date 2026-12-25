/** The part of OneSignal's page script used here: https://documentation.onesignal.com/docs/en/web-sdk-reference */

/** A push that arrived, as OneSignal gives it to its listeners. */
export interface OneSignalNotification {
  readonly title?: string;
  readonly body?: string;
  readonly launchURL?: string;
  readonly additionalData?: object;
}

/** The object OneSignal hands to each function in `OneSignalDeferred`. */
export interface OneSignalPage {
  init(options: {
    readonly appId: string;
    readonly allowLocalhostAsSecureOrigin?: boolean;
    readonly serviceWorkerPath?: string;
    readonly serviceWorkerParam?: { readonly scope: string };
  }): Promise<void>;
  /** Settles when OneSignal's servers answered, which may be much later or never. */
  login(externalId: string, token?: string): Promise<void>;
  logout(): Promise<void>;
  updateUserJwt(externalId: string, token: string): Promise<void>;
  readonly User: {
    setLanguage(language: string): void;
    addEventListener(
      event: "userJwtInvalidated",
      listener: (event: { readonly externalId: string }) => void,
    ): void;
    readonly PushSubscription: { optIn(): Promise<void>; optOut(): Promise<void> };
  };
  readonly Notifications: {
    requestPermission(): Promise<unknown>;
    addEventListener(
      event: "foregroundWillDisplay",
      listener: (event: { readonly notification: OneSignalNotification }) => void,
    ): void;
  };
}

/** The browser globals this module reads, typed here since the package also builds for servers. */
export interface OneSignalBrowser {
  OneSignalDeferred?: ((page: OneSignalPage) => Promise<void>)[];
  readonly location: { readonly hostname: string };
  readonly Notification: { readonly permission: string };
  readonly document: {
    createElement(tag: "script"): {
      src: string;
      defer: boolean;
      onerror: (() => void) | null;
    };
    readonly head: { append(element: object): void };
  };
}
