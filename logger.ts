export function info(message: string): void {
  console.info(`[g2g-helper-bot] ${message}`);
}

export function warn(message: string): void {
  console.warn(`[g2g-helper-bot] ${message}`);
}

export function error(message: string, cause?: unknown): void {
  console.error(`[g2g-helper-bot] ${message}`, cause ?? "");
}