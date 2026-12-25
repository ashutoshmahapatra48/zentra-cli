import pino from 'pino';
import { debugPath } from '../config/paths.js';
import { mkdir, appendFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { AppError } from '../errors/app-error.js';
/**
 * Choose the diagnostic destination for this execution.
 * @param root Zentra home directory.
 * @param id Session or execution ID used to group log entries.
 * @param level Minimum severity to record.
 * @param debug Write to a private file on the first qualifying event.
 * @param dev Write to stderr when file debugging is off.
 * @returns A diagnostic logger, or undefined during normal CLI use.
 */
export function logger(
  root: string,
  id: string,
  level: string,
  debug: boolean,
  dev: boolean,
) {
  if (!debug && !dev) return;
  let pending = Promise.resolve();
  let failed = false;
  const path = debugPath(root, id);
  const log = pino(
    { level, base: { id } },
    debug
      ? {
          /** Queue a formatted Pino record behind earlier writes to preserve event order. */
          write(line: string) {
            pending = pending
              .then(async () => {
                if (failed) return;
                await mkdir(dirname(path), { recursive: true, mode: 0o700 });
                await appendFile(path, line, { mode: 0o600 });
              })
              // Keep a diagnostic write failure from interrupting the response stream.
              .catch(() => {
                failed = true;
              });
          },
        }
      : process.stderr,
  );
  return {
    /** Record latency and optional token counts without including the conversation text. */
    completed: (
      durationMs: number,
      usage?: { inputTokens: number; outputTokens: number },
    ) => log.info({ durationMs, usage }, 'completed'),
    /** Record only the application error code to keep upstream error details private. */
    failure: (code: string) => log.error({ code }, 'failure'),
    /** Wait for queued records and surface any deferred file failure at shutdown. */
    async close() {
      log.flush();
      await pending;
      if (failed)
        throw new AppError(
          'SESSION_WRITE_ERROR',
          'Cannot write diagnostics. Check ~/.zentra/logs permissions.',
        );
    },
  };
}
