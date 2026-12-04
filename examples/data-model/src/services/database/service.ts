/** Opens SQLite from the application's `database` entry, supplying users-model extensions and an inactive-user lookup override. */
import { defineDrizzleService } from "@relkit/drizzle";
import * as schema from "./schema/index.js";
import usersModel from "./models/users.model.js";

export default defineDrizzleService({
  schema,
  models: { users: usersModel },
  // #region user-overrides
  overrides: {
    users: {
      findOne: async ({ args, base }) => {
        const user = await base(args);
        return user?.active === false ? null : user;
      },
    },
  },
  // #endregion user-overrides
});
