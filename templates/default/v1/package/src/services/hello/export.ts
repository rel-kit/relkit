/** Exports the hello service for other RelKit applications to import. */
import { exportService } from "relkit/services";
import { formatName } from "./hooks/format-name.hook.js";
import { props } from "./props.js";
import { hello } from "./service.js";

export default exportService(hello, {
  description: "Greets a name for the importing application.",
  props,
  hooks: { formatName },
  dev: { props: { appName: "dev" } },
});
