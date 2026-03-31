import type { AppPluginDefinition } from "../../../apps/web/src/plugins/types";
import { QaRunnerPage } from "./pages/QaRunnerPage";

export const qaRunnerPlugin: AppPluginDefinition = {
  id: "qa-runner",
  name: "QA Runner",
  status: "active",
  description: "Manual and AI-driven testing with Playwright integration.",
  resource: { name: "qa", list: "/qa" },
  route: {
    path: "/qa/*",
    render: () => <QaRunnerPage />,
  },
};