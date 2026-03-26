import { describe, it, expect, beforeAll } from 'vitest';
import { getBaseUrl } from '../../helpers/test-server';
import { authenticatedFetch, loginAsAdmin } from '../../helpers/auth-helper';

describe('Incident Management Plugin API', () => {
  let baseUrl: string;
  let token: string;

  beforeAll(async () => {
    baseUrl = getBaseUrl();
    const loginResult = await loginAsAdmin();
    token = loginResult.token;
  });

  describe('POST /plugin/incident-management/incidents', () => {
    it('should create a new incident', async () => {
      const response = await authenticatedFetch('/plugin/incident-management/incidents', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Test Incident',
          description: 'This is a test incident description',
          severity: 'high',
        }),
      });

      expect(response.status).toBe(201);
      const data = await response.json();
      expect(data.ok).toBe(true);
      expect(data.data).toBeDefined();
      expect(data.data.id).toBeDefined();
      expect(data.data.title).toBe('Test Incident');
      expect(data.data.severity).toBe('high');
      expect(data.data.status).toBe('open');
    });

    it('should reject incident without title', async () => {
      const response = await authenticatedFetch('/plugin/incident-management/incidents', {
        method: 'POST',
        body: JSON.stringify({
          description: 'Description without title',
          severity: 'high',
        }),
      });

      expect(response.status).toBe(400);
    });

    it('should reject incident with invalid severity', async () => {
      const response = await authenticatedFetch('/plugin/incident-management/incidents', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Test Incident',
          description: 'Description',
          severity: 'invalid',
        }),
      });

      expect(response.status).toBe(400);
    });
  });

  describe('GET /plugin/incident-management/incidents', () => {
    it('should list incidents', async () => {
      const response = await authenticatedFetch('/plugin/incident-management/incidents');

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.ok).toBe(true);
      expect(Array.isArray(data.data)).toBe(true);
      expect(data.pagination).toBeDefined();
    });

    it('should filter incidents by status', async () => {
      const response = await authenticatedFetch('/plugin/incident-management/incidents?status=open');

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.ok).toBe(true);
    });

    it('should filter incidents by severity', async () => {
      const response = await authenticatedFetch('/plugin/incident-management/incidents?severity=high');

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.ok).toBe(true);
    });

    it('should support pagination', async () => {
      const response = await authenticatedFetch('/plugin/incident-management/incidents?limit=10&offset=0');

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.pagination.limit).toBe(10);
      expect(data.pagination.offset).toBe(0);
    });
  });

  describe('GET /plugin/incident-management/incidents/:id', () => {
    it('should get incident by ID', async () => {
      // First create an incident
      const createResponse = await authenticatedFetch('/plugin/incident-management/incidents', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Get Test Incident',
          description: 'Description',
          severity: 'medium',
        }),
      });
      const createData = await createResponse.json();
      const incidentId = createData.data.id;

      // Then get it
      const response = await authenticatedFetch(`/plugin/incident-management/incidents/${incidentId}`);

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.ok).toBe(true);
      expect(data.data.id).toBe(incidentId);
      expect(data.data.title).toBe('Get Test Incident');
    });

    it('should return 404 for non-existent incident', async () => {
      const response = await authenticatedFetch('/plugin/incident-management/incidents/non-existent-id');

      expect(response.status).toBe(404);
    });
  });

  describe('PUT /plugin/incident-management/incidents/:id', () => {
    it('should update incident', async () => {
      // First create an incident
      const createResponse = await authenticatedFetch('/plugin/incident-management/incidents', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Update Test Incident',
          description: 'Original description',
          severity: 'low',
        }),
      });
      const createData = await createResponse.json();
      const incidentId = createData.data.id;

      // Then update it
      const response = await authenticatedFetch(`/plugin/incident-management/incidents/${incidentId}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: 'Updated Title',
          severity: 'critical',
        }),
      });

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.ok).toBe(true);
      expect(data.data.title).toBe('Updated Title');
      expect(data.data.severity).toBe('critical');
    });

    it('should update incident status', async () => {
      // First create an incident
      const createResponse = await authenticatedFetch('/plugin/incident-management/incidents', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Status Test Incident',
          description: 'Description',
          severity: 'medium',
        }),
      });
      const createData = await createResponse.json();
      const incidentId = createData.data.id;

      // Update status
      const response = await authenticatedFetch(`/plugin/incident-management/incidents/${incidentId}`, {
        method: 'PUT',
        body: JSON.stringify({
          status: 'investigating',
        }),
      });

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.data.status).toBe('investigating');
    });
  });

  describe('POST /plugin/incident-management/incidents/:id/assign', () => {
    it('should assign incident to user', async () => {
      // First create an incident
      const createResponse = await authenticatedFetch('/plugin/incident-management/incidents', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Assign Test Incident',
          description: 'Description',
          severity: 'high',
        }),
      });
      const createData = await createResponse.json();
      const incidentId = createData.data.id;

      // Assign it
      const response = await authenticatedFetch(`/plugin/incident-management/incidents/${incidentId}/assign`, {
        method: 'POST',
        body: JSON.stringify({
          assigneeId: 'test-user-id',
          reason: 'Assigned for investigation',
        }),
      });

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.ok).toBe(true);
      expect(data.data.assigneeId).toBe('test-user-id');
    });
  });

  describe('POST /plugin/incident-management/incidents/:id/unassign', () => {
    it('should unassign incident', async () => {
      // First create and assign an incident
      const createResponse = await authenticatedFetch('/plugin/incident-management/incidents', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Unassign Test Incident',
          description: 'Description',
          severity: 'medium',
        }),
      });
      const createData = await createResponse.json();
      const incidentId = createData.data.id;

      await authenticatedFetch(`/plugin/incident-management/incidents/${incidentId}/assign`, {
        method: 'POST',
        body: JSON.stringify({
          assigneeId: 'test-user-id',
        }),
      });

      // Unassign it
      const response = await authenticatedFetch(`/plugin/incident-management/incidents/${incidentId}/unassign`, {
        method: 'POST',
        body: JSON.stringify({
          reason: 'Unassigned for review',
        }),
      });

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.ok).toBe(true);
      expect(data.data.assigneeId).toBeNull();
    });
  });

  describe('POST /plugin/incident-management/incidents/:id/comments', () => {
    it('should add comment to incident', async () => {
      // First create an incident
      const createResponse = await authenticatedFetch('/plugin/incident-management/incidents', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Comment Test Incident',
          description: 'Description',
          severity: 'low',
        }),
      });
      const createData = await createResponse.json();
      const incidentId = createData.data.id;

      // Add comment
      const response = await authenticatedFetch(`/plugin/incident-management/incidents/${incidentId}/comments`, {
        method: 'POST',
        body: JSON.stringify({
          content: 'This is a test comment',
        }),
      });

      expect(response.status).toBe(201);
      const data = await response.json();
      expect(data.ok).toBe(true);
      expect(data.data.content).toBe('This is a test comment');
    });
  });

  describe('GET /plugin/incident-management/incidents/:id/comments', () => {
    it('should get comments for incident', async () => {
      // First create an incident
      const createResponse = await authenticatedFetch('/plugin/incident-management/incidents', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Get Comments Test',
          description: 'Description',
          severity: 'medium',
        }),
      });
      const createData = await createResponse.json();
      const incidentId = createData.data.id;

      // Get comments
      const response = await authenticatedFetch(`/plugin/incident-management/incidents/${incidentId}/comments`);

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.ok).toBe(true);
      expect(Array.isArray(data.data)).toBe(true);
    });
  });

  describe('GET /plugin/incident-management/incidents/:id/assignments', () => {
    it('should get assignments for incident', async () => {
      // First create an incident
      const createResponse = await authenticatedFetch('/plugin/incident-management/incidents', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Get Assignments Test',
          description: 'Description',
          severity: 'high',
        }),
      });
      const createData = await createResponse.json();
      const incidentId = createData.data.id;

      // Get assignments
      const response = await authenticatedFetch(`/plugin/incident-management/incidents/${incidentId}/assignments`);

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.ok).toBe(true);
      expect(Array.isArray(data.data)).toBe(true);
    });
  });

  describe('GET /plugin/incident-management/incidents/:id/status-changes', () => {
    it('should get status changes for incident', async () => {
      // First create an incident
      const createResponse = await authenticatedFetch('/plugin/incident-management/incidents', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Get Status Changes Test',
          description: 'Description',
          severity: 'low',
        }),
      });
      const createData = await createResponse.json();
      const incidentId = createData.data.id;

      // Get status changes
      const response = await authenticatedFetch(`/plugin/incident-management/incidents/${incidentId}/status-changes`);

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.ok).toBe(true);
      expect(Array.isArray(data.data)).toBe(true);
    });
  });
});