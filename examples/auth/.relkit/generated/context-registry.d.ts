type RelkitApplicationEnv = import("relkit/config").ResolvedEnv<typeof import("../../relkit.config.js")["default"]["env"]["shape"]>;
type RelkitApplicationConnections = import("relkit/config").ApplicationConnectionsOf<typeof import("../../relkit.config.js")["default"]>;
type RelkitDatabaseDrivers = import("relkit/config").DatabaseDriversOf<typeof import("../../relkit.config.js")["default"]>;
type RelkitApplicationAccess = import("@relkit/better-auth").InferBetterAuthAccess<typeof import("../../src/services/auth/service.js")["auth"]["handler"]>;

declare global {
  namespace Relkit {
    interface ApplicationEnv extends RelkitApplicationEnv {}
    interface ApplicationConnections extends RelkitApplicationConnections {}
    interface DatabaseDrivers extends RelkitDatabaseDrivers {}
    interface ApplicationContextRegistry {
    readonly database: import("relkit/database").Database<typeof import("../../src/services/database/service.js")["database"]>;
    readonly auth: import("relkit/functions").AuthContext<import("@relkit/better-auth").InferBetterAuthSession<typeof import("../../src/services/auth/service.js")["auth"]["handler"]>>;
    }
    interface ApplicationAccess extends RelkitApplicationAccess {}
    interface TaskRegistry {
    }
    interface JobRegistry {
    }
    interface HandleServices {
    readonly "account": typeof import("../../src/services/account/service.js")["account"];
    readonly "auth": typeof import("../../src/services/auth/service.js")["auth"];
    readonly "database": typeof import("../../src/services/database/service.js")["database"];
    }
    interface HandleDatabases {
    readonly "database": typeof import("../../src/services/database/service.js")["database"];
    }
    interface HandleCaches {
    }
    interface HandleBuckets {
    }
    interface HandleChannels {
    }
    interface HandleAgents {
    }
    namespace Names {
      interface Agents {
      }
      interface Buckets {
      }
      interface Caches {
      }
      interface Channels {
      }
      interface Constants {
      }
      interface Emails {
      }
      interface Errors {
      }
      interface Events {
      }
      interface Functions {
        readonly "account.session": typeof import("../../src/services/account/functions/session.function.js")["session"];
      }
      interface Jobs {
      }
      interface Middleware {
      }
      interface Pdfs {
      }
      interface Prompts {
      }
      interface Services {
        readonly "account": typeof import("../../src/services/account/service.js")["account"];
        readonly "auth": typeof import("../../src/services/auth/service.js")["auth"];
        readonly "database": typeof import("../../src/services/database/service.js")["database"];
      }
      interface Tasks {
      }
      interface Tools {
      }
      interface Transforms {
      }
      interface Databases {
        readonly "database": typeof import("../../src/services/database/service.js")["database"];
      }
      interface Listed {
        readonly "account": { readonly functions: "account.session" };
      }
      interface PublicFunctions {
        readonly "account.session": typeof import("../../src/services/account/functions/session.function.js")["session"];
      }
    }
  }
}

export {};
