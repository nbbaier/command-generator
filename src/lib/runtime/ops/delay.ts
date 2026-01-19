// Delay operation handler - pauses execution for a specified duration

export interface DelayConfig {
  /** Duration in milliseconds (max 30000ms / 30 seconds) */
  duration: number;
}

const MAX_DELAY_MS = 30000; // 30 seconds max to prevent abuse

export async function executeDelay(config: DelayConfig): Promise<{ delayed: number }> {
  const duration = Math.min(Math.max(0, config.duration), MAX_DELAY_MS);

  await new Promise((resolve) => setTimeout(resolve, duration));

  return { delayed: duration };
}
