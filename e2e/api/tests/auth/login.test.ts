import { describe, it, expect, beforeAll } from 'vitest';
import { getBaseUrl } from '../../helpers/test-server';
import { loginAsAdmin, authenticatedFetch } from '../../helpers/auth-helper';

describe('Authentication API', () => {
  let baseUrl: string;

  beforeAll(() => {
    baseUrl = getBaseUrl();
  });

  describe('POST /auth/login', () => {
    it('should login with valid admin credentials', async () => {
      const response = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'direct',
          email: 'admin@e2e.local',
          password: 'e2e-test-pass-123',
        }),
      });

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.ok).toBe(true);
      expect(data.token).toBeDefined();
      expect(data.user).toBeDefined();
      expect(data.user.email).toBe('admin@e2e.local');
      expect(data.user.role).toBe('admin');
    });

    it('should reject invalid credentials', async () => {
      const response = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'direct',
          email: 'admin@e2e.local',
          password: 'wrong-password',
        }),
      });

      expect(response.status).toBe(401);
      const data = await response.json();
      expect(data.ok).toBe(false);
      expect(data.error).toBeDefined();
    });

    it('should reject missing email', async () => {
      const response = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'direct',
          password: 'password123',
        }),
      });

      expect(response.status).toBe(400);
    });

    it('should reject missing password', async () => {
      const response = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'direct',
          email: 'admin@e2e.local',
        }),
      });

      expect(response.status).toBe(400);
    });

    it('should reject unsupported provider', async () => {
      const response = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'unsupported',
          email: 'admin@e2e.local',
          password: 'password123',
        }),
      });

      expect(response.status).toBe(400);
    });
  });

  describe('GET /auth/me', () => {
    it('should return current user with valid token', async () => {
      const { token } = await loginAsAdmin();
      
      const response = await fetch(`${baseUrl}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.user).toBeDefined();
      expect(data.user.email).toBe('admin@e2e.local');
    });

    it('should reject request without token', async () => {
      const response = await fetch(`${baseUrl}/auth/me`);

      expect(response.status).toBe(401);
    });

    it('should reject request with invalid token', async () => {
      const response = await fetch(`${baseUrl}/auth/me`, {
        headers: { Authorization: 'Bearer invalid-token' },
      });

      expect(response.status).toBe(401);
    });
  });

  describe('GET /auth/permissions', () => {
    it('should return user permissions', async () => {
      const response = await authenticatedFetch('/auth/permissions');

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.roles).toBeDefined();
      expect(data.permissions).toBeDefined();
      expect(Array.isArray(data.roles)).toBe(true);
      expect(Array.isArray(data.permissions)).toBe(true);
    });
  });

  describe('POST /auth/logout', () => {
    it('should logout successfully', async () => {
      const { token } = await loginAsAdmin();
      
      const response = await fetch(`${baseUrl}/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.ok).toBe(true);
    });
  });
});