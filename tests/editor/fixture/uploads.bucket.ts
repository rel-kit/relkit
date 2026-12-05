/** Bucket bound to one of the application's storage entries. */
import { defineBucket } from "relkit/buckets";

export default defineBucket({
  id: "orders.uploads",
  connection: "uploads",
  visibility: "private",
  maxObjectBytes: 5_000_000,
});
