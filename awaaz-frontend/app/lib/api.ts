/**
 * Awaaz-AI Centralized API Client
 * Connects frontend Next.js App Router to Node/Express MySQL Backend
 */

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  notifications?: any[];
  complaints?: any[];
  error?: {
    code: string;
    message: string;
  };
}

export class ApiError extends Error {
  code: string;
  status: number;
  data?: any;

  constructor(message: string, code = "UNKNOWN_ERROR", status = 500, data?: any) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.data = data;
  }
}

/**
 * Retrieve local JWT token
 */
export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem("awaaz_token");
  } catch {
    return null;
  }
}

/**
 * Persist or clear JWT token and auxiliary role cookie
 */
export function setStoredToken(token: string | null, role?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) {
      localStorage.setItem("awaaz_token", token);
      if (role) {
        document.cookie = `awaaz_role=${role}; path=/; max-age=604800; SameSite=Lax`;
      }
    } else {
      localStorage.removeItem("awaaz_token");
      document.cookie = "awaaz_role=; path=/; max-age=0; SameSite=Lax";
    }
  } catch (err) {
    console.error("Storage error:", err);
  }
}

/**
 * Core fetch wrapper with Bearer token injection and error normalization
 */
async function request<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const url = endpoint.startsWith("http") ? endpoint : `${BASE_URL}${endpoint}`;
  const token = getStoredToken();

  const headers = new Headers(options.headers || {});
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  // Set default JSON Content-Type unless body is FormData
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  try {
    const res = await fetch(url, {
      ...options,
      headers
    });

    let json: any = null;
    const contentType = res.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
      try {
        json = await res.json();
      } catch {
        json = null;
      }
    }

    if (!res.ok) {
      const errorCode = json?.error?.code || (res.status === 413 ? "FILE_TOO_LARGE" : res.status === 404 ? "RESOURCE_NOT_FOUND" : res.status === 403 ? "FORBIDDEN" : res.status === 401 ? "UNAUTHORIZED" : "SERVER_ERROR");
      const errorMessage = json?.error?.message || json?.message || (res.status === 413 ? "File size exceeds limit (5MB)." : "An error occurred while processing request.");

      // If unauthorized on protected calls, clear stale auth state
      if (res.status === 401 && !endpoint.includes("/auth/verify-otp") && !endpoint.includes("/auth/staff-login")) {
        setStoredToken(null);
      }

      throw new ApiError(errorMessage, errorCode, res.status, json);
    }

    return json as ApiResponse<T>;
  } catch (error: any) {
    if (error instanceof ApiError) {
      throw error;
    }
    throw new ApiError(
      error.message || "Network connection to backend server failed.",
      "NETWORK_ERROR",
      0
    );
  }
}

export const api = {
  get: <T = any>(endpoint: string, headers?: HeadersInit) =>
    request<T>(endpoint, { method: "GET", headers }),

  post: <T = any>(endpoint: string, body?: any, headers?: HeadersInit) =>
    request<T>(endpoint, {
      method: "POST",
      body: body instanceof FormData ? body : JSON.stringify(body),
      headers
    }),

  put: <T = any>(endpoint: string, body?: any, headers?: HeadersInit) =>
    request<T>(endpoint, {
      method: "PUT",
      body: body instanceof FormData ? body : JSON.stringify(body),
      headers
    }),

  delete: <T = any>(endpoint: string, headers?: HeadersInit) =>
    request<T>(endpoint, { method: "DELETE", headers }),

  upload: <T = any>(endpoint: string, formData: FormData, headers?: HeadersInit) =>
    request<T>(endpoint, {
      method: "POST",
      body: formData,
      headers
    }),

  postFormData: <T = any>(endpoint: string, formData: FormData, headers?: HeadersInit) =>
    request<T>(endpoint, {
      method: "POST",
      body: formData,
      headers
    }),

  getBaseUrl: () => BASE_URL
};
