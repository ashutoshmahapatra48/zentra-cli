import type { ErrorCode } from './error-codes.js';
export class AppError extends Error {
  /**
   * Create a failure that the CLI can display safely.
   * @param code Stable identifier used in diagnostic logs.
   * @param message Public explanation suitable for stderr.
   * @param cause Original error, which may contain sensitive details.
   * @param retryable Whether another attempt could succeed before output begins.
   */
  constructor(
    public code: ErrorCode,
    message: string,
    cause?: unknown,
    public retryable = false,
  ) {
    super(message, { cause });
  }
}
