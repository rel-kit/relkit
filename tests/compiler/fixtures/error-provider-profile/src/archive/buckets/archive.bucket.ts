import { defineBucket } from "relkit";

const archive = defineBucket({
  id: "archive.objects",
  connection: "missing-profile",
  visibility: "private",
});

export default archive;
