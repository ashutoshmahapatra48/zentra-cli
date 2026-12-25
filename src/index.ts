#!/usr/bin/env node
import { cli } from './cli/index.js';
import { report } from './errors/error-handler.js';
/** Report a fatal error using the same safe messages as the interactive loop, then exit with status 1. */
function fatal(error: unknown) {
  report(error);
  process.exit(1);
}
process.on('uncaughtException', fatal);
process.on('unhandledRejection', fatal);
cli.parseAsync().catch(fatal);
