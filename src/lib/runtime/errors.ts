// Operation-specific error handling with helpful messages

export interface OperationErrorDetails {
  operation: string;
  message: string;
  suggestion?: string;
  context?: Record<string, unknown>;
}

export class OperationError extends Error {
  public readonly operation: string;
  public readonly suggestion?: string;
  public readonly context?: Record<string, unknown>;

  constructor(details: OperationErrorDetails) {
    const fullMessage = details.suggestion
      ? `${details.message}\n\nSuggestion: ${details.suggestion}`
      : details.message;

    super(fullMessage);
    this.name = "OperationError";
    this.operation = details.operation;
    this.suggestion = details.suggestion;
    this.context = details.context;
  }
}

/**
 * Parse an error and return operation-specific details
 */
export function parseOperationError(
  operation: string,
  error: Error | unknown,
  config?: Record<string, unknown>
): OperationError {
  const errorMessage = error instanceof Error ? error.message : String(error);

  switch (operation) {
    case "httpRequest":
      return parseHttpError(errorMessage, config);

    case "shell":
      return parseShellError(errorMessage, config);

    case "fileRead":
    case "fileWrite":
      return parseFileError(operation, errorMessage, config);

    case "transform":
      return parseTransformError(errorMessage, config);

    case "clipboard":
      return parseClipboardError(errorMessage, config);

    case "open":
      return parseOpenError(errorMessage, config);

    default:
      return new OperationError({
        operation,
        message: `${operation} operation failed: ${errorMessage}`,
      });
  }
}

function parseHttpError(message: string, config?: Record<string, unknown>): OperationError {
  const url = config?.url as string | undefined;

  // Timeout errors
  if (message.includes("timeout") || message.includes("timed out")) {
    return new OperationError({
      operation: "httpRequest",
      message: `HTTP request timed out${url ? ` for ${url}` : ""}`,
      suggestion:
        "The server took too long to respond. Try increasing the timeout value or check if the API endpoint is accessible.",
      context: { url },
    });
  }

  // Connection errors
  if (message.includes("ECONNREFUSED") || message.includes("ENOTFOUND")) {
    return new OperationError({
      operation: "httpRequest",
      message: `Could not connect to ${url || "the server"}`,
      suggestion:
        "Check that the URL is correct and the server is running. Verify your internet connection.",
      context: { url },
    });
  }

  // Authentication errors
  if (message.includes("401") || message.includes("Unauthorized")) {
    return new OperationError({
      operation: "httpRequest",
      message: `Authentication failed for ${url || "the API"}`,
      suggestion:
        "Check that your API key or token is correct and not expired. Ensure the Authorization header is properly formatted.",
      context: { url },
    });
  }

  // Forbidden
  if (message.includes("403") || message.includes("Forbidden")) {
    return new OperationError({
      operation: "httpRequest",
      message: `Access denied to ${url || "the resource"}`,
      suggestion:
        "You don't have permission to access this resource. Check your API credentials and permissions.",
      context: { url },
    });
  }

  // Not found
  if (message.includes("404") || message.includes("Not Found")) {
    return new OperationError({
      operation: "httpRequest",
      message: `Resource not found at ${url || "the endpoint"}`,
      suggestion: "Verify the URL is correct. The resource may have been moved or deleted.",
      context: { url },
    });
  }

  // Rate limiting
  if (message.includes("429") || message.includes("Too Many Requests")) {
    return new OperationError({
      operation: "httpRequest",
      message: "Rate limit exceeded",
      suggestion:
        "You've made too many requests. Wait a moment and try again, or add a delay between requests.",
      context: { url },
    });
  }

  // Server errors
  if (message.includes("500") || message.includes("502") || message.includes("503")) {
    return new OperationError({
      operation: "httpRequest",
      message: `Server error from ${url || "the API"}`,
      suggestion: "The server is experiencing issues. Try again later or check the service status.",
      context: { url },
    });
  }

  // Invalid URL
  if (message.includes("Invalid URL")) {
    return new OperationError({
      operation: "httpRequest",
      message: `Invalid URL: ${url || "unknown"}`,
      suggestion:
        "Check that the URL is properly formatted with protocol (https://). Ensure template variables are correctly interpolated.",
      context: { url },
    });
  }

  return new OperationError({
    operation: "httpRequest",
    message: `HTTP request failed: ${message}`,
    context: { url },
  });
}

function parseShellError(message: string, config?: Record<string, unknown>): OperationError {
  const command = config?.command as string | undefined;

  // Command not found
  if (message.includes("ENOENT") || message.includes("not found") || message.includes("command not found")) {
    const cmdName = command?.split(" ")[0];
    return new OperationError({
      operation: "shell",
      message: `Command not found: ${cmdName || "unknown"}`,
      suggestion: `Make sure '${cmdName}' is installed and available in your PATH.`,
      context: { command },
    });
  }

  // Permission denied
  if (message.includes("EACCES") || message.includes("Permission denied")) {
    return new OperationError({
      operation: "shell",
      message: "Permission denied when executing command",
      suggestion:
        "The command may require elevated privileges. Check file permissions or try with appropriate access.",
      context: { command },
    });
  }

  // Dangerous characters
  if (message.includes("dangerous") || message.includes("metacharacters")) {
    return new OperationError({
      operation: "shell",
      message: "Command contains restricted shell characters",
      suggestion:
        "For security, pipes (|), redirects (>), and other shell operators are not allowed. Restructure your command to avoid these.",
      context: { command },
    });
  }

  // Timeout
  if (message.includes("timeout") || message.includes("ETIMEDOUT")) {
    return new OperationError({
      operation: "shell",
      message: "Command execution timed out",
      suggestion: "The command took too long to complete. Try increasing the timeout or optimizing the command.",
      context: { command },
    });
  }

  return new OperationError({
    operation: "shell",
    message: `Shell command failed: ${message}`,
    context: { command },
  });
}

function parseFileError(
  operation: string,
  message: string,
  config?: Record<string, unknown>
): OperationError {
  const path = config?.path as string | undefined;
  const isRead = operation === "fileRead";

  // File not found
  if (message.includes("ENOENT") || message.includes("no such file")) {
    return new OperationError({
      operation,
      message: `File not found: ${path || "unknown path"}`,
      suggestion: isRead
        ? "Check that the file exists and the path is correct. Paths are relative to the support directory."
        : "Check that the parent directory exists.",
      context: { path },
    });
  }

  // Permission denied
  if (message.includes("EACCES") || message.includes("Permission denied")) {
    return new OperationError({
      operation,
      message: `Permission denied: ${path || "unknown path"}`,
      suggestion: `You don't have permission to ${isRead ? "read" : "write"} this file. Check file permissions.`,
      context: { path },
    });
  }

  // Path outside support directory
  if (message.includes("outside") || message.includes("supportPath")) {
    return new OperationError({
      operation,
      message: "File access denied: path outside allowed directory",
      suggestion: "File operations are restricted to the extension's support directory for security.",
      context: { path },
    });
  }

  return new OperationError({
    operation,
    message: `File ${isRead ? "read" : "write"} failed: ${message}`,
    context: { path },
  });
}

function parseTransformError(message: string, config?: Record<string, unknown>): OperationError {
  const template = config?.template as string | undefined;

  // Missing variable
  if (message.includes("undefined") || message.includes("Cannot read")) {
    return new OperationError({
      operation: "transform",
      message: "Template references undefined variable",
      suggestion:
        "Check that all {{variable}} references in your template exist in the data context. Use the 'default' helper for optional values: {{default myVar 'fallback'}}",
      context: { template: template?.substring(0, 100) },
    });
  }

  // Syntax error
  if (message.includes("Parse error") || message.includes("Expecting")) {
    return new OperationError({
      operation: "transform",
      message: "Template syntax error",
      suggestion:
        "Check your Handlebars template syntax. Common issues: unclosed {{, mismatched {{#if}}/{{/if}} blocks, or invalid helper usage.",
      context: { template: template?.substring(0, 100) },
    });
  }

  return new OperationError({
    operation: "transform",
    message: `Template transformation failed: ${message}`,
    context: { template: template?.substring(0, 100) },
  });
}

function parseClipboardError(message: string, config?: Record<string, unknown>): OperationError {
  const action = config?.action as string | undefined;

  return new OperationError({
    operation: "clipboard",
    message: `Clipboard ${action || "operation"} failed: ${message}`,
    suggestion: "Make sure Raycast has clipboard access permissions in System Preferences.",
  });
}

function parseOpenError(message: string, config?: Record<string, unknown>): OperationError {
  const target = config?.target as string | undefined;

  if (message.includes("ENOENT") || message.includes("not found")) {
    return new OperationError({
      operation: "open",
      message: `Could not open: ${target || "unknown target"}`,
      suggestion:
        "Check that the URL or application path is correct. For apps, use the full path or app name.",
      context: { target },
    });
  }

  return new OperationError({
    operation: "open",
    message: `Failed to open ${target || "target"}: ${message}`,
    context: { target },
  });
}
