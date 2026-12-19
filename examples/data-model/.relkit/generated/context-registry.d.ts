type RelkitApplicationEnv = import("relkit/config").ResolvedEnv<typeof import("../../relkit.config.js")["default"]["env"]["shape"]>;
type RelkitApplicationConnections = import("relkit/config").ApplicationConnectionsOf<typeof import("../../relkit.config.js")["default"]>;
type RelkitDatabaseDrivers = import("relkit/config").DatabaseDriversOf<typeof import("../../relkit.config.js")["default"]>;

declare global {
  namespace Relkit {
    interface ApplicationEnv extends RelkitApplicationEnv {}
    interface ApplicationConnections extends RelkitApplicationConnections {}
    interface DatabaseDrivers extends RelkitDatabaseDrivers {}
    interface ApplicationContextRegistry {
    readonly database: import("relkit/database").Database<typeof import("../../src/services/database/service.js")["database"]>;
    }
    interface TaskRegistry {
    }
    interface JobRegistry {
    }
    interface HandleServices {
    readonly "database": typeof import("../../src/services/database/service.js")["database"];
    readonly "users": typeof import("../../src/services/users/service.js")["users"];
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
        readonly "users.listUsers": typeof import("../../src/services/users/functions/list-users.function.js")["listUsers"];
        readonly "users.registerMember": typeof import("../../src/services/users/functions/register-member.function.js")["registerMember"];
        readonly "users.updateUserEmail": typeof import("../../src/services/users/functions/update-user-email.function.js")["updateUserEmail"];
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
        readonly "database": typeof import("../../src/services/database/service.js")["database"];
        readonly "users": typeof import("../../src/services/users/service.js")["users"];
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
        readonly "users": { readonly functions: "users.listUsers" | "users.registerMember" | "users.updateUserEmail" };
      }
      interface PublicFunctions {
        readonly "users.listUsers": typeof import("../../src/services/users/functions/list-users.function.js")["listUsers"];
        readonly "users.registerMember": typeof import("../../src/services/users/functions/register-member.function.js")["registerMember"];
        readonly "users.updateUserEmail": typeof import("../../src/services/users/functions/update-user-email.function.js")["updateUserEmail"];
      }
    }
  }
}

export {};
