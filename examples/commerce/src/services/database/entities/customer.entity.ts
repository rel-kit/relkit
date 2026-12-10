/** A store's customers. Each belongs to one store, and the `store` filter scopes every read to it. */
import { defineEntity } from "relkit/database";

export const Customer = defineEntity(
  "Customer",
  (t) => ({
    id: t.id(),
    storeId: t.string().index(),
    email: t.string(),
    name: t.string().nullable(),
  }),
  {
    filters: {
      // On by default: a read without the store's params fails with RELKIT_DB_FILTER_PARAMS.
      store: {
        where: (params: { storeId: string }) => ({ storeId: params.storeId }),
        enabled: true,
      },
    },
  },
);
