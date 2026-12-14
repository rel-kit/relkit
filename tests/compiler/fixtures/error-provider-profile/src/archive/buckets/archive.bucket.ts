import { defineBucket } from "relkit";

export const objects = defineBucket({
  id: "objects",
  connection: "missing-profile",
  visibility: "private",
});
