/** An entity with a default tenant filter and a default soft-delete filter. */
import { defineEntity } from "relkit/database";

export const Project = defineEntity(
  "Project",
  (t) => ({
    id: t.id(),
    organizationId: t.string().index(),
    name: t.string(),
    archived: t.boolean().default(false),
  }),
  {
    filters: {
      tenant: {
        where: (params: { organizationId: string }) => ({
          organizationId: params.organizationId,
        }),
        default: true,
      },
      live: { where: { archived: false }, default: true },
    },
  },
);
