/**
 * API Client abstraction for mFilterIt ABM Agent backend.
 * Handles both relative '/api' calls (via server.ts) and external FastAPI endpoints.
 * Provides consistent error extraction based on Section 18 specification.
 */

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

export class ApiError extends Error {
  status?: number;
  code?: string;
  data?: unknown;

  constructor(message: string, status?: number, code?: string, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export async function apiClient<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = API_BASE_URL ? `${API_BASE_URL}${cleanEndpoint}` : cleanEndpoint;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...(options.headers as Record<string, string>),
  };

  try {
    const response = await fetch(url, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const errorJson = await response.json().catch(() => null);
      if (response.status === 401 && errorJson?.code === 'AUTH_REQUIRED') {
        try { window.dispatchEvent(new Event('abm-auth-required')); } catch {}
      }

      // Handle standard error format { error: true, message: "...", code: "..." }
      let message = response.status === 413 ? 'This file is too large to send through the server (limit about 4 MB). Connect Google Drive in Settings → Integrations so large files upload directly.'
        : response.status === 504 ? 'The server took too long to answer. Please try again.'
        : `Request failed (${response.status}${response.statusText ? ' ' + response.statusText : ''})`;
      let code = 'API_ERROR';

      if (errorJson) {
        if (typeof errorJson.message === 'string') {
          message = errorJson.message;
          code = errorJson.code || code;
        } else if (typeof errorJson.error === 'string') {
          message = errorJson.error;
        } else if (typeof errorJson.detail === 'string') {
          message = errorJson.detail;
        } else if (typeof errorJson.detail === 'object' && errorJson.detail !== null) {
          message = errorJson.detail.message || JSON.stringify(errorJson.detail);
          code = errorJson.detail.code || code;
        }
      } else {
        message = [502, 503, 504].includes(response.status)
          ? `The app server did not respond (HTTP ${response.status}). It may have stopped or is still starting — check the Codespace terminal running "npm run dev" for the red error, then retry.`
          : `Request failed with status ${response.status}${response.statusText ? ` (${response.statusText})` : ''}`;
      }

      throw new ApiError(message, response.status, code, errorJson);
    }

    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    throw new ApiError(
      error instanceof Error ? error.message : 'Network request failed. Is the backend running?'
    );
  }
}
