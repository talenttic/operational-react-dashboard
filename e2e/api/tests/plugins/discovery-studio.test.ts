import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { authenticatedFetch } from "../../helpers/auth-helper";
import { getBaseUrl, getTempDir } from "../../helpers/test-server";

const getDbPath = () => path.join(getTempDir(), "e2e.sqlite");
const discoveryStudioEnabled = process.env.ENABLE_PLUGIN_DISCOVERY_STUDIO !== "false";

describe.runIf(discoveryStudioEnabled)("Discovery Studio Plugin API", () => {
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
          automationToolCategory: "iPaaS",
          automationToolLink: "https://example.com/tool",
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
    expect(savedStep.automationToolCategory).toBe("iPaaS");
    expect(savedStep.automationToolLink).toBe("https://example.com/tool");
    expect(savedStep.automationNotes).toBe("Classify intent and route to appropriate team.");

    const getResponse = await authenticatedFetch(`/plugin/discovery-studio/sessions/${sessionId}`);
    expect(getResponse.status).toBe(200);
    const getData = await getResponse.json();
    const fetchedStep = getData?.data?.steps?.find((step: { id: string }) => step.id === stepId);

    expect(fetchedStep).toBeTruthy();
    expect(fetchedStep.automationType).toBe("partial");
    expect(fetchedStep.automationTool).toBe("n8n");
    expect(fetchedStep.automationToolCategory).toBe("iPaaS");
    expect(fetchedStep.automationToolLink).toBe("https://example.com/tool");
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

  it("blocks invite session creation when disabled", async () => {
    const sessionId = `e2e-discovery-invite-${randomUUID()}`;
    const payload = {
      id: sessionId,
      name: "E2E Invite Session",
      status: "draft",
      steps: [],
      outputs: [],
      painPoints: [],
      triggers: [],
    };

    const seedResponse = await authenticatedFetch(`/plugin/discovery-studio/sessions/${sessionId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    expect(seedResponse.status).toBe(200);

    const inviteResponse = await authenticatedFetch(`/plugin/discovery-studio/invites`, {
      method: "POST",
      body: JSON.stringify({ sessionId }),
    });
    expect(inviteResponse.status).toBe(200);
    const inviteJson = await inviteResponse.json();
    const token = inviteJson?.data?.token;
    const inviteId = inviteJson?.data?.inviteId;
    expect(token).toBeTruthy();
    expect(inviteId).toBeTruthy();

    const configResponse = await authenticatedFetch(`/config/admin?profile=default`, {
      method: "PUT",
      body: JSON.stringify({
        discovery: {
          allowClientSessionCreation: false,
        },
      }),
    });
    expect(configResponse.status).toBe(200);

    const deleteResponse = await authenticatedFetch(`/plugin/discovery-studio/sessions/${sessionId}`, {
      method: "DELETE",
    });
    expect(deleteResponse.status).toBe(200);

    const codeResponse = await authenticatedFetch(
      `/plugin/discovery-studio/invites/${inviteId}/verification-code`,
      { method: "POST" },
    );
    expect(codeResponse.status).toBe(200);
    const codeJson = await codeResponse.json();
    const code = codeJson?.data?.code;
    expect(code).toBeTruthy();

    const verifyResponse = await fetch(
      `${getBaseUrl()}/plugin/discovery-studio/invite/${token}/verify`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      },
    );
    expect(verifyResponse.status).toBe(200);
    const verifyJson = await verifyResponse.json();
    const accessToken = verifyJson?.data?.accessToken;
    expect(accessToken).toBeTruthy();

    const inviteSaveResponse = await fetch(
      `${getBaseUrl()}/plugin/discovery-studio/invite/${token}/sessions/${sessionId}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-discovery-access-token": accessToken,
        },
        body: JSON.stringify(payload),
      },
    );
    expect(inviteSaveResponse.status).toBe(403);
    const inviteSaveJson = await inviteSaveResponse.json();
    expect(inviteSaveJson?.errorInfo?.code).toBe("session_creation_disabled");
  });

  it("limits verification code access to admins and expires codes", async () => {
    const sessionId = `e2e-discovery-code-${randomUUID()}`;
    const payload = {
      id: sessionId,
      name: "E2E Verification Code",
      status: "draft",
      steps: [],
      outputs: [],
      painPoints: [],
      triggers: [],
    };

    const seedResponse = await authenticatedFetch(`/plugin/discovery-studio/sessions/${sessionId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    expect(seedResponse.status).toBe(200);

    const inviteResponse = await authenticatedFetch(`/plugin/discovery-studio/invites`, {
      method: "POST",
      body: JSON.stringify({ sessionId }),
    });
    expect(inviteResponse.status).toBe(200);
    const inviteJson = await inviteResponse.json();
    const inviteId = inviteJson?.data?.inviteId;
    expect(inviteId).toBeTruthy();

    const generateResponse = await authenticatedFetch(
      `/plugin/discovery-studio/invites/${inviteId}/verification-code`,
      { method: "POST" },
    );
    expect(generateResponse.status).toBe(200);

    const unauthResponse = await fetch(
      `${getBaseUrl()}/plugin/discovery-studio/invites/${inviteId}/verification-code`,
    );
    expect([401, 403]).toContain(unauthResponse.status);

    const adminGetResponse = await authenticatedFetch(
      `/plugin/discovery-studio/invites/${inviteId}/verification-code`,
    );
    expect(adminGetResponse.status).toBe(200);

    const { DatabaseSync } = await import("node:sqlite");
    const db = new DatabaseSync(getDbPath());
    db.prepare("UPDATE discovery_invites SET verification_expires_at = ? WHERE id = ?").run(
      new Date(Date.now() - 60_000).toISOString(),
      inviteId,
    );
    db.close();

    const expiredResponse = await authenticatedFetch(
      `/plugin/discovery-studio/invites/${inviteId}/verification-code`,
    );
    expect(expiredResponse.status).toBe(410);
  });

  it("returns status and client notes in invite read payload", async () => {
    const sessionId = `e2e-discovery-invite-read-${randomUUID()}`;
    const payload = {
      id: sessionId,
      name: "E2E Invite Read",
      status: "review",
      clientStatus: "Reviewing",
      clientNotes: "We are reviewing the automation plan.",
      steps: [],
      outputs: [],
      painPoints: [],
      triggers: [],
    };

    const seedResponse = await authenticatedFetch(`/plugin/discovery-studio/sessions/${sessionId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    expect(seedResponse.status).toBe(200);

    const inviteResponse = await authenticatedFetch(`/plugin/discovery-studio/invites`, {
      method: "POST",
      body: JSON.stringify({ sessionId }),
    });
    expect(inviteResponse.status).toBe(200);
    const inviteJson = await inviteResponse.json();
    const token = inviteJson?.data?.token;
    const inviteId = inviteJson?.data?.inviteId;
    expect(token).toBeTruthy();
    expect(inviteId).toBeTruthy();

    const codeResponse = await authenticatedFetch(
      `/plugin/discovery-studio/invites/${inviteId}/verification-code`,
      { method: "POST" },
    );
    expect(codeResponse.status).toBe(200);
    const codeJson = await codeResponse.json();
    const code = codeJson?.data?.code;
    expect(code).toBeTruthy();

    const verifyResponse = await fetch(
      `${getBaseUrl()}/plugin/discovery-studio/invite/${token}/verify`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      },
    );
    expect(verifyResponse.status).toBe(200);
    const verifyJson = await verifyResponse.json();
    const accessToken = verifyJson?.data?.accessToken;
    expect(accessToken).toBeTruthy();

    const inviteReadResponse = await fetch(
      `${getBaseUrl()}/plugin/discovery-studio/invite/${token}`,
      {
        headers: {
          "x-discovery-access-token": accessToken,
        },
      },
    );
    expect(inviteReadResponse.status).toBe(200);
    const inviteReadJson = await inviteReadResponse.json();
    expect(inviteReadJson?.data?.status).toBe("review");
    expect(inviteReadJson?.data?.clientNotes).toBe("We are reviewing the automation plan.");
    expect(typeof inviteReadJson?.data?.updatedAt).toBe("string");
  });

  it("enforces session-scoped access tokens and collaborator roles", async () => {
    const sessionId = `e2e-discovery-invite-role-${randomUUID()}`;
    const payload = {
      id: sessionId,
      name: "E2E Invite Role",
      status: "draft",
      steps: [],
      outputs: [],
      painPoints: [],
      triggers: [],
    };

    const seedResponse = await authenticatedFetch(`/plugin/discovery-studio/sessions/${sessionId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    expect(seedResponse.status).toBe(200);

    const inviteResponse = await authenticatedFetch(`/plugin/discovery-studio/invites`, {
      method: "POST",
      body: JSON.stringify({ sessionId }),
    });
    expect(inviteResponse.status).toBe(200);
    const inviteJson = await inviteResponse.json();
    const token = inviteJson?.data?.token;
    const inviteId = inviteJson?.data?.inviteId;
    expect(token).toBeTruthy();
    expect(inviteId).toBeTruthy();

    const codeResponse = await authenticatedFetch(
      `/plugin/discovery-studio/invites/${inviteId}/verification-code`,
      { method: "POST" },
    );
    const codeJson = await codeResponse.json();
    const code = codeJson?.data?.code;

    const verifyResponse = await fetch(
      `${getBaseUrl()}/plugin/discovery-studio/invite/${token}/verify`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      },
    );
    const verifyJson = await verifyResponse.json();
    const accessToken = verifyJson?.data?.accessToken;

    const collaboratorsResponse = await fetch(
      `${getBaseUrl()}/plugin/discovery-studio/invite/${token}/collaborators`,
      { headers: { "x-discovery-access-token": accessToken } },
    );
    expect(collaboratorsResponse.status).toBe(200);

    const inviteResponse2 = await authenticatedFetch(`/plugin/discovery-studio/invites`, {
      method: "POST",
      body: JSON.stringify({ sessionId }),
    });
    const inviteJson2 = await inviteResponse2.json();
    const token2 = inviteJson2?.data?.token;
    const inviteId2 = inviteJson2?.data?.inviteId;
    expect(token2).toBeTruthy();
    expect(inviteId2).toBeTruthy();

    const codeResponse2 = await authenticatedFetch(
      `/plugin/discovery-studio/invites/${inviteId2}/verification-code`,
      { method: "POST" },
    );
    const codeJson2 = await codeResponse2.json();
    const code2 = codeJson2?.data?.code;

    const verifyResponse2 = await fetch(
      `${getBaseUrl()}/plugin/discovery-studio/invite/${token2}/verify`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code2 }),
      },
    );
    const verifyJson2 = await verifyResponse2.json();
    const accessToken2 = verifyJson2?.data?.accessToken;

    const wrongTokenResponse = await fetch(
      `${getBaseUrl()}/plugin/discovery-studio/invite/${token2}/collaborators`,
      { headers: { "x-discovery-access-token": accessToken } },
    );
    expect(wrongTokenResponse.status).toBe(403);

    const roleUpdateResponse = await authenticatedFetch(
      `/plugin/discovery-studio/sessions/${sessionId}/collaborators/${inviteId2}`,
      {
        method: "PATCH",
        body: JSON.stringify({ role: "viewer" }),
      },
    );
    expect(roleUpdateResponse.status).toBe(200);

    const viewerResponse = await fetch(
      `${getBaseUrl()}/plugin/discovery-studio/invite/${token2}/collaborators`,
      { headers: { "x-discovery-access-token": accessToken2 } },
    );
    expect(viewerResponse.status).toBe(403);
  });
});
