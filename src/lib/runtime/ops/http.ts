// HTTP request operation handler

import fetch from "node-fetch";
import { HttpRequestConfig } from "../../../types/command-spec";

// Extended config that includes retry settings
interface HttpRequestConfigWithRetry extends HttpRequestConfig {
  retries?: number; // Number of retry attempts (0-5, default 0)
  retryDelay?: number; // Initial delay between retries in ms (default 1000)
}

// HTTP status codes that should trigger a retry
const RETRYABLE_STATUS_CODES = [408, 429, 500, 502, 503, 504];

/**
 * Sleep for a specified duration
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Check if an error is retryable (network errors or specific HTTP status codes)
 */
function isRetryableError(error: Error, statusCode?: number): boolean {
  // Network errors are retryable
  if (error.name === "FetchError" || error.message.includes("network") || error.message.includes("ECONNRESET")) {
    return true;
  }

  // Specific HTTP status codes are retryable
  if (statusCode && RETRYABLE_STATUS_CODES.includes(statusCode)) {
    return true;
  }

  return false;
}

export async function executeHttpRequest(config: HttpRequestConfigWithRetry): Promise<unknown> {
  // Validate URL protocol to prevent SSRF
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(config.url);
  } catch (err) {
    throw new Error(`Invalid URL: ${config.url}`);
  }
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw new Error(`Unsupported protocol: ${parsedUrl.protocol}. Only HTTP and HTTPS are allowed.`);
  }

  const timeoutMs = typeof config.timeout === "number" ? config.timeout : 30000;
  const maxRetries = Math.min(Math.max(0, config.retries ?? 0), 5); // Clamp to 0-5
  const initialRetryDelay = config.retryDelay ?? 1000;

  let lastError: Error | null = null;
  let lastStatusCode: number | undefined;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    // If this is a retry, wait with exponential backoff
    if (attempt > 0) {
      const backoffDelay = initialRetryDelay * Math.pow(2, attempt - 1);
      await sleep(backoffDelay);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(config.url, {
        method: config.method,
        headers: config.headers,
        body: config.body ? JSON.stringify(config.body) : undefined,
        signal: controller.signal,
      });

      lastStatusCode = response.status;

      if (!response.ok) {
        const error = new Error(`HTTP ${response.status}: ${response.statusText}`);

        // Check if we should retry
        if (attempt < maxRetries && isRetryableError(error, response.status)) {
          lastError = error;
          continue;
        }

        throw error;
      }

      const contentType = response.headers.get("content-type");
      if (contentType?.includes("application/json")) {
        return await response.json();
      }
      return await response.text();
    } catch (err: unknown) {
      const error = err as Error;

      if (error.name === "AbortError") {
        lastError = new Error(`HTTP request timed out after ${timeoutMs}ms`);
      } else {
        lastError = error;
      }

      // Check if we should retry
      if (attempt < maxRetries && isRetryableError(lastError, lastStatusCode)) {
        continue;
      }

      throw lastError;
    } finally {
      clearTimeout(timeout);
    }
  }

  // If we exhausted all retries, throw the last error
  throw lastError || new Error("HTTP request failed after all retry attempts");
}
