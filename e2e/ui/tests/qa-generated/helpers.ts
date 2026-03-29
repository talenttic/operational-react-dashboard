import { type ConsoleMessage, type Page, type Response } from "@playwright/test";

export const attachRuntimeCollectors = (
  page: Page,
): {
  consoleErrors: string[];
  apiFailures: Array<{ status: number; url: string }>;
} => {
  const consoleErrors: string[] = [];
  const apiFailures: Array<{ status: number; url: string }> = [];

  page.on("console", (message: ConsoleMessage) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });

  page.on("response", (response: Response) => {
    const request = response.request();
    const resourceType = request.resourceType();
    if (resourceType !== "fetch" && resourceType !== "xhr") {
      return;
    }
    if (response.status() >= 400) {
      apiFailures.push({ status: response.status(), url: response.url() });
    }
  });

  return { consoleErrors, apiFailures };
};
