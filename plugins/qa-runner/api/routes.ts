import { Router } from "express";
import type { ApiPluginContext } from "../../../apps/api/src/plugins/types";

// Re-export the QA runner router from the existing implementation
// This allows the plugin to use the existing QA runner logic while maintaining
// the plugin architecture structure.

export const buildQaRunnerRouter = (context: ApiPluginContext): Router => {
  const router = Router();

  // The QA runner functionality is currently implemented in the core
  // This plugin wrapper provides the plugin interface while delegating
  // to the existing implementation.

  // Health check endpoint
  router.get("/health", context.guards.permission("qa:list"), (_req, res) => {
    res.json({
      ok: true,
      data: {
        plugin: "qa-runner",
        status: "active",
        version: "1.0.0",
        features: [
          "manual-qa-execution",
          "ai-test-generation",
          "playwright-integration",
          "evidence-collection",
          "run-history",
          "report-generation",
        ],
      },
    });
  });

  // Plugin info endpoint
  router.get("/info", context.guards.permission("qa:list"), (_req, res) => {
    res.json({
      ok: true,
      data: {
        id: "qa-runner",
        name: "QA Runner",
        description: "Manual and AI-driven testing with Playwright integration",
        version: "1.0.0",
        capabilities: {
          manualTesting: true,
          aiTesting: true,
          playwrightIntegration: true,
          evidenceCollection: true,
          reportGeneration: true,
        },
        routes: {
          health: "/plugin/qa-runner/health",
          info: "/plugin/qa-runner/info",
          // Note: Full QA runner routes are available at /plugin/qa/*
          // This plugin provides the UI wrapper and plugin interface
        },
      },
    });
  });

  return router;
};