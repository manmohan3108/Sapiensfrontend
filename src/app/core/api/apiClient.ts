import { apiConfig } from '../config/apiConfig';
import { ApiError, ApiResponse } from '../../types/apiTypes';
import { authenticatedFetch } from '../auth/authSession';
import type { RateLimitedRequestInit } from './rateLimits';

class ApiClient {
  private baseUrl: string;
  private defaultHeaders: Record<string, string>;

  constructor() {
    this.baseUrl = apiConfig.baseUrl;
    this.defaultHeaders = apiConfig.headers;
  }

  // Always read timeout from config so it picks up any runtime changes
  private get timeout(): number {
    return apiConfig.timeout;
  }

  private async request<T>(
    endpoint: string,
    options: RateLimitedRequestInit = {}
  ): Promise<ApiResponse<T>> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const url = `${this.baseUrl}${endpoint}`;
      const response = await authenticatedFetch(url, {
        ...options,
        headers: {
          ...this.defaultHeaders,
          ...options.headers,
        },
        signal: options.signal ? AbortSignal.any([controller.signal, options.signal]) : controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const body = await response.clone().json().catch(() => null) as
          { error?: string; code?: string; run_id?: string } | null;
        const error: ApiError = {
          message: body?.error ?? `Request failed (HTTP ${response.status})`,
          status: response.status,
          ...(typeof body?.code === 'string' ? { code: body.code } : {}),
          ...(typeof body?.run_id === 'string' ? { runId: body.run_id } : {}),
        };
        throw error;
      }

      const data = await response.json();
      return {
        data,
        success: true,
      };
    } catch (error) {
      clearTimeout(timeoutId);
      
      if (error instanceof Error) {
        const apiError: ApiError = {
          message: ['AbortError', 'TimeoutError'].includes(error.name)
            ? 'Request timeout' 
            : error.message,
        };
        throw apiError;
      }
      
      throw error;
    }
  }

  async get<T>(endpoint: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'GET',
    });
  }

  async post<T>(
    endpoint: string,
    data?: unknown,
    options: RateLimitedRequestInit = {}
  ): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  async postBinary<T>(
    endpoint: string,
    data: Blob,
    options: RateLimitedRequestInit = {}
  ): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      ...options, method: 'POST', body: data,
      headers: { ...options.headers, 'Content-Type': data.type },
    });
  }

  async postFormData<T>(
    endpoint: string,
    formData: FormData
  ): Promise<ApiResponse<T>> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const url = `${this.baseUrl}${endpoint}`;
      
      // Don't include default headers for FormData - let browser set Content-Type with boundary
      const response = await authenticatedFetch(url, {
        method: 'POST',
        body: formData,
        signal: controller.signal,
        // Explicitly don't set Content-Type - browser will set it with boundary
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        const error: ApiError = {
          code: body?.code,
          message: body?.error ?? `Upload failed (HTTP ${response.status})`,
          status: response.status,
        };
        throw error;
      }

      // Handle empty responses or non-JSON responses
      let data;
      const contentType = response.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        data = await response.json();
      } else {
        // For empty or non-JSON responses, return empty object
        data = {} as T;
      }

      return {
        data,
        success: true,
      };
    } catch (error) {
      clearTimeout(timeoutId);
      
      if (error instanceof Error) {
        const apiError: ApiError = {
          message: error.name === 'AbortError' 
            ? 'Request timeout' 
            : error.message,
        };
        throw apiError;
      }
      
      throw error;
    }
  }
}

export const apiClient = new ApiClient();
