/** An entity with a tenant filter and a soft-delete filter, both on by default. */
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
        enabled: true,
      },
      live: { where: { archived: false }, enabled: true },
    },
  },
);
