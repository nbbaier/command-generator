// CommandSpec interpreter - executes command specifications

import { environment } from "@raycast/api";
import Handlebars from "handlebars";
import { CommandSpec, ExecutionResult, ExecutionContext } from "../../types/command-spec";
import { executeHttpRequest } from "./ops/http";
import { executeShell } from "./ops/shell";
import { executeTransform } from "./ops/transform";
import { executeFileRead, executeFileWrite } from "./ops/file";
import { executeClipboard } from "./ops/clipboard";
import { executeOpen } from "./ops/open";
import { executeShowToast, executeShowHUD } from "./ops/ui";
import { executeDelay } from "./ops/delay";
import {
  Operation,
  ConditionalConfig,
  HttpRequestConfig,
  ShellConfig,
  TransformConfig,
  FileReadConfig,
  FileWriteConfig,
  ClipboardConfig,
  OpenConfig,
  ShowToastConfig,
  ShowHUDConfig,
  DelayConfig,
} from "../../types/command-spec";
import { parseOperationError } from "./errors";

export class InterpreterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InterpreterError";
  }
}

/**
 * Validate that all required environment variables are set
 */
export function validateRequiredEnvVars(spec: CommandSpec): { valid: boolean; missing: string[] } {
  if (!spec.requiredEnvVars || spec.requiredEnvVars.length === 0) {
    return { valid: true, missing: [] };
  }

  const missing: string[] = [];
  for (const envVar of spec.requiredEnvVars) {
    const value = process.env[envVar.name];
    if (!value || value.trim() === "") {
      missing.push(envVar.description ? `${envVar.name} (${envVar.description})` : envVar.name);
    }
  }

  return { valid: missing.length === 0, missing };
}

/**
 * Execute a CommandSpec with optional form input values
 */
export async function executeCommandSpec(
  spec: CommandSpec,
  formValues?: Record<string, unknown>,
): Promise<ExecutionResult> {
  // Validate required environment variables
  const envValidation = validateRequiredEnvVars(spec);
  if (!envValidation.valid) {
    throw new InterpreterError(
      `Missing required environment variables: ${envValidation.missing.join(", ")}. ` +
        `Please set these in your environment before running this command.`
    );
  }

  // Initialize execution context
  const context: ExecutionContext = {
    env: process.env as Record<string, string>,
    input: formValues || {},
    supportPath: environment.supportPath,
    assetsPath: environment.assetsPath,
  };

  // Execute operations sequentially
  for (let i = 0; i < spec.steps.length; i++) {
    const step = spec.steps[i];

    // Interpolate config before execution so we can use it in error messages
    const interpolatedConfig = interpolateConfig(step.config, context);

    try {
      const result = await executeOperation(step.type, interpolatedConfig, context, false);

      // Store result in context if outputVar is specified
      if (step.outputVar) {
        context[step.outputVar] = result;
      }
    } catch (error) {
      // Use operation-specific error parsing for better error messages
      const operationError = parseOperationError(step.type, error, interpolatedConfig);
      throw new InterpreterError(
        `Step ${i + 1} (${step.type}) failed: ${operationError.message}`,
      );
    }
  }

  // Return execution result with context for UI rendering
  return {
    data: context,
    uiBinding: spec.ui,
    actions: spec.actions,
  };
}

/**
 * Execute a single operation
 */
async function executeOperation(
  type: string,
  config: Record<string, unknown>,
  context: ExecutionContext,
  shouldInterpolate: boolean = true,
): Promise<unknown> {
  // Interpolate templates in config (unless already done)
  const interpolatedConfig = shouldInterpolate ? interpolateConfig(config, context) : config;

  switch (type) {
    case "httpRequest":
      return await executeHttpRequest(interpolatedConfig as unknown as HttpRequestConfig);

    case "shell":
      return await executeShell(interpolatedConfig as unknown as ShellConfig);

    case "transform":
      return await executeTransform(interpolatedConfig as unknown as TransformConfig);

    case "fileRead":
      return await executeFileRead(interpolatedConfig as unknown as FileReadConfig);

    case "fileWrite":
      return await executeFileWrite(interpolatedConfig as unknown as FileWriteConfig);

    case "clipboard":
      return await executeClipboard(interpolatedConfig as unknown as ClipboardConfig);

    case "open":
      return await executeOpen(interpolatedConfig as unknown as OpenConfig);

    case "showToast":
      return await executeShowToast(interpolatedConfig as unknown as ShowToastConfig);

    case "showHUD":
      return await executeShowHUD(interpolatedConfig as unknown as ShowHUDConfig);

    case "delay":
      return await executeDelay(interpolatedConfig as unknown as DelayConfig);

    case "conditional":
      return await executeConditional(interpolatedConfig, context);

    default:
      throw new InterpreterError(`Unknown operation type: ${type}`);
  }
}

/**
 * Execute a conditional operation - evaluates condition and runs appropriate branch
 */
async function executeConditional(
  config: Record<string, unknown>,
  context: ExecutionContext,
): Promise<{ branch: "then" | "else" | "none"; results: unknown[] }> {
  const conditionalConfig = config as unknown as ConditionalConfig;

  // Evaluate the condition using Handlebars
  const conditionTemplate = Handlebars.compile(`{{#if ${conditionalConfig.condition}}}true{{/if}}`);
  const conditionResult = conditionTemplate(context);
  const isTruthy = conditionResult === "true";

  const results: unknown[] = [];
  const operations = isTruthy ? conditionalConfig.then : (conditionalConfig.else || []);

  // Execute the appropriate branch
  for (const op of operations) {
    const result = await executeOperation(op.type, op.config, context);
    if (op.outputVar) {
      context[op.outputVar] = result;
    }
    results.push(result);
  }

  return {
    branch: isTruthy ? "then" : conditionalConfig.else ? "else" : "none",
    results,
  };
}

/**
 * Interpolate Handlebars templates in config using context
 */
function interpolateConfig(config: Record<string, unknown>, context: ExecutionContext): Record<string, unknown> {
  try {
    function interpolateValue(value: unknown): unknown {
      if (typeof value === "string") {
        const template = Handlebars.compile(value);
        return template(context);
      } else if (Array.isArray(value)) {
        return value.map(interpolateValue);
      } else if (value && typeof value === "object") {
        const result: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(value)) {
          result[k] = interpolateValue(v);
        }
        return result;
      } else {
        return value;
      }
    }
    return interpolateValue(config) as Record<string, unknown>;
  } catch (error) {
    throw new InterpreterError(`Template interpolation failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Interpolate a single template string using context
 */
export function interpolateTemplate(template: string, context: Record<string, unknown>): string {
  try {
    const compiled = Handlebars.compile(template);
    return compiled(context);
  } catch (error) {
    throw new InterpreterError(`Template interpolation failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}
