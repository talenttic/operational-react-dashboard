import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { authenticatedFetch } from "../../helpers/auth-helper";

describe("Discovery Studio Plugin API", () => {
  it("persists per-step automation fields", async () => {
    const sessionId = `e2e-discovery-${randomUUID()}`;
    const stepId = `step-${randomUUID()}`;

    const payload = {
      id: sessionId,
      name: "E2E Discovery Automation",
      status: "in_progress",
      steps: [
        {
          id: stepId,
          title: "Initial intake",
          description: "Review inbound request",
          actor: "Sales rep",
          systems: ["Email"],
          recipientTeam: "Sales",
          recipientOther: "",
          approvalRequired: false,
          approverRole: "",
          existingAutomation: false,
          existingAutomationDetails: "",
          automationNotes: "Classify intent and route to appropriate team.",
          automationType: "partial",
          automationTool: "n8n",
          decisions: [],
          outputs: [],
          painPoints: [],
        },
      ],
    };

    const putResponse = await authenticatedFetch(`/plugin/discovery-studio/sessions/${sessionId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });

    expect(putResponse.status).toBe(200);
    const putData = await putResponse.json();
    const savedStep = putData?.data?.steps?.find((step: { id: string }) => step.id === stepId);

    expect(savedStep).toBeTruthy();
    expect(savedStep.automationType).toBe("partial");
    expect(savedStep.automationTool).toBe("n8n");
    expect(savedStep.automationNotes).toBe("Classify intent and route to appropriate team.");

    const getResponse = await authenticatedFetch(`/plugin/discovery-studio/sessions/${sessionId}`);
    expect(getResponse.status).toBe(200);
    const getData = await getResponse.json();
    const fetchedStep = getData?.data?.steps?.find((step: { id: string }) => step.id === stepId);

    expect(fetchedStep).toBeTruthy();
    expect(fetchedStep.automationType).toBe("partial");
    expect(fetchedStep.automationTool).toBe("n8n");
    expect(fetchedStep.automationNotes).toBe("Classify intent and route to appropriate team.");
  });

  it("generates AI suggestions when enabled", async () => {
    const sessionId = `e2e-discovery-ai-${randomUUID()}`;
    const stepId = `step-${randomUUID()}`;

    const payload = {
      id: sessionId,
      name: "E2E Discovery AI",
      status: "in_progress",
      steps: [
        {
          id: stepId,
          title: "Inbound request",
          description: "Review incoming intake",
          actor: "Support",
          systems: ["Email", "CRM"],
          recipientTeam: "Support",
          recipientOther: "",
          approvalRequired: false,
          approverRole: "",
          existingAutomation: false,
          existingAutomationDetails: "",
          automationNotes: "",
          automationType: "manual",
          automationTool: "",
          decisions: [],
          outputs: [],
          painPoints: ["Manual triage slows response time."],
        },
      ],
    };

    const seedResponse = await authenticatedFetch(`/plugin/discovery-studio/sessions/${sessionId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    expect(seedResponse.status).toBe(200);

    const statusResponse = await authenticatedFetch("/plugin/discovery-studio/ai/status");
    expect(statusResponse.status).toBe(200);
    const statusJson = await statusResponse.json();
    expect(statusJson?.data?.enabled).toBe(true);

    const stepResponse = await authenticatedFetch(
      `/plugin/discovery-studio/sessions/${sessionId}/ai/steps/${stepId}/automation`,
      { method: "POST" },
    );
    expect(stepResponse.status).toBe(200);
    const stepJson = await stepResponse.json();
    expect(stepJson?.data?.kind).toBe("step_automation");

    const summaryResponse = await authenticatedFetch(`/plugin/discovery-studio/sessions/${sessionId}/ai/summary`, {
      method: "POST",
    });
    expect(summaryResponse.status).toBe(200);
    const summaryJson = await summaryResponse.json();
    expect(summaryJson?.data?.kind).toBe("session_summary");

    const workflowResponse = await authenticatedFetch(`/plugin/discovery-studio/sessions/${sessionId}/ai/workflow`, {
      method: "POST",
    });
    expect(workflowResponse.status).toBe(200);
    const workflowJson = await workflowResponse.json();
    expect(workflowJson?.data?.kind).toBe("workflow_draft");

    const listResponse = await authenticatedFetch(`/plugin/discovery-studio/sessions/${sessionId}/ai`);
    expect(listResponse.status).toBe(200);
    const listJson = await listResponse.json();
    expect(Array.isArray(listJson?.data)).toBe(true);
    expect(listJson.data.length).toBeGreaterThanOrEqual(3);
  });

  it("supports threaded comments across target types", async () => {
    const sessionId = `e2e-discovery-comments-${randomUUID()}`;
    const stepId = `step-${randomUUID()}`;
    const decisionId = `decision-${randomUUID()}`;
    const triggerChannel = "email";

    const payload = {
      id: sessionId,
      name: "E2E Discovery Comments",
      status: "in_progress",
      triggers: [{ channel: triggerChannel, description: "Inbound email" }],
      steps: [
        {
          id: stepId,
          title: "Qualification",
          description: "Review request",
          actor: "Sales",
          systems: ["Email"],
          recipientTeam: "Sales",
          recipientOther: "",
          approvalRequired: false,
          approverRole: "",
          existingAutomation: false,
          existingAutomationDetails: "",
          automationNotes: "",
          automationType: "manual",
          automationTool: "",
          decisions: [
            {
              id: decisionId,
              condition: "Lead is qualified",
              outcome: "Assign to AE",
              parentId: null,
              branchLabel: "",
              positionX: null,
              positionY: null,
            },
          ],
          outputs: [],
          painPoints: [],
        },
      ],
    };

    const seedResponse = await authenticatedFetch(`/plugin/discovery-studio/sessions/${sessionId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    expect(seedResponse.status).toBe(200);

    const createComment = async (targetType: string, targetId: string | null, body: string) => {
      const response = await authenticatedFetch(`/plugin/discovery-studio/sessions/${sessionId}/comments`, {
        method: "POST",
        body: JSON.stringify({ body, targetType, targetId }),
      });
      expect(response.status).toBe(201);
      const json = await response.json();
      expect(json?.data?.id).toBeTruthy();
      return json.data as { id: string; threadId: string };
    };

    const replyComment = async (parentId: string, body: string) => {
      const response = await authenticatedFetch(`/plugin/discovery-studio/sessions/${sessionId}/comments`, {
        method: "POST",
        body: JSON.stringify({ body, targetType: "session", targetId: null, parentId }),
      });
      expect(response.status).toBe(201);
      const json = await response.json();
      return json.data as { id: string; parentId: string };
    };

    const sessionComment = await createComment("session", null, "Session note");
    await replyComment(sessionComment.id, "Session reply");
    await createComment("step", stepId, "Step note");
    await createComment("decision", decisionId, "Decision note");
    await createComment("trigger", triggerChannel, "Trigger note");

    const listResponse = await authenticatedFetch(`/plugin/discovery-studio/sessions/${sessionId}/comments`);
    expect(listResponse.status).toBe(200);
    const listJson = await listResponse.json();
    expect(Array.isArray(listJson?.data)).toBe(true);
    const comments = listJson.data as Array<{ targetType: string; targetId: string | null }>;
    const types = comments.map((comment) => comment.targetType);
    expect(types).toContain("session");
    expect(types).toContain("step");
    expect(types).toContain("decision");
    expect(types).toContain("trigger");
  });
});
