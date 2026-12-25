import { AppError } from './app-error.js';
/** Print a user-safe error to stderr and return its code for structured logging. */
export function report(error: unknown) {
  const failure =
    error instanceof AppError
      ? error
      : new AppError('UNKNOWN_ERROR', 'Unexpected failure.', error);
  console.error(failure.message);
  return failure.code;
}
