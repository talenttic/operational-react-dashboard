import { getBaseUrl } from './test-server';

export interface LoginResult {
  token: string;
  user: {
    id: string;
    email: string;
    name: string;
    role: string;
  };
}

export const loginAsAdmin = async (): Promise<LoginResult> => {
  const baseUrl = getBaseUrl();
  const response = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider: 'direct',
      email: 'admin@e2e.local',
      password: 'e2e-test-pass-123',
    }),
  });

  if (!response.ok) {
    throw new Error(`Login failed: ${response.status}`);
  }

  return response.json() as Promise<LoginResult>;
};

export const loginAsUser = async (email: string, password: string): Promise<LoginResult> => {
  const baseUrl = getBaseUrl();
  const response = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider: 'direct',
      email,
      password,
    }),
  });

  if (!response.ok) {
    throw new Error(`Login failed: ${response.status}`);
  }

  return response.json() as Promise<LoginResult>;
};

export const authenticatedFetch = async (
  path: string,
  options: RequestInit = {},
): Promise<Response> => {
  const { token } = await loginAsAdmin();
  const baseUrl = getBaseUrl();
  
  return fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });
};