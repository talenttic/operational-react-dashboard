import type { ApiPluginDefinition } from "../../../apps/api/src/plugins/types";
import { buildQaRunnerRouter } from "./routes";

export const qaRunnerApiPlugin: ApiPluginDefinition = {
  id: "qa-runner",
  mountPath: "/plugin/qa-runner",
  register: (app, context) => {
    app.use("/plugin/qa-runner", buildQaRunnerRouter(context));
  },
};
