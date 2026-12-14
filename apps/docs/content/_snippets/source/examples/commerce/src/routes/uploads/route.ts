/** Admits bounded multipart upload requests to the assets service's validated image handler. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: {
    target: "assets.uploadAssets",
    accept: "multipart/form-data",
    maxBodyBytes: 10 * 1024 * 1024,
  },
});
