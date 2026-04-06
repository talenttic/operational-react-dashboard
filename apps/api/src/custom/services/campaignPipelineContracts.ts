export type CampaignContractRefs = {
  settingsSchema: {
    schema: string;
    version: string;
  };
  triggers: {
    trelloWebhook: {
      key: string;
      inputSchema: {
        schema: string;
        version: string;
      };
    };
    trelloPoll: {
      key: string;
      inputSchema: {
        schema: string;
        version: string;
      };
    };
    manualRun: {
      key: string;
      inputSchema: {
        schema: string;
        version: string;
      };
    };
  };
  actions: {
    runAutomation: {
      key: string;
      inputSchema: {
        schema: string;
        version: string;
      };
      outputSchema: {
        schema: string;
        version: string;
      };
    };
    dispatchProduction: {
      key: string;
      inputSchema: {
        schema: string;
        version: string;
      };
      outputSchema: {
        schema: string;
        version: string;
      };
    };
  };
};

export const createCampaignContractRefs = (): CampaignContractRefs => ({
  settingsSchema: {
    schema: "schema://campaign-pipelines/settings",
    version: "1.0.0",
  },
  triggers: {
    trelloWebhook: {
      key: "trello.webhook",
      inputSchema: {
        schema: "schema://campaign-pipelines/triggers/trello.webhook.input",
        version: "1.0.0",
      },
    },
    trelloPoll: {
      key: "trello.poll",
      inputSchema: {
        schema: "schema://campaign-pipelines/triggers/trello.poll.input",
        version: "1.0.0",
      },
    },
    manualRun: {
      key: "manual.run",
      inputSchema: {
        schema: "schema://campaign-pipelines/triggers/manual.run.input",
        version: "1.0.0",
      },
    },
  },
  actions: {
    runAutomation: {
      key: "automation.run",
      inputSchema: {
        schema: "schema://campaign-pipelines/actions/automation.run.input",
        version: "1.0.0",
      },
      outputSchema: {
        schema: "schema://campaign-pipelines/actions/automation.run.output",
        version: "1.0.0",
      },
    },
    dispatchProduction: {
      key: "production.dispatch",
      inputSchema: {
        schema: "schema://campaign-pipelines/actions/production.dispatch.input",
        version: "1.0.0",
      },
      outputSchema: {
        schema: "schema://campaign-pipelines/actions/production.dispatch.output",
        version: "1.0.0",
      },
    },
  },
});
