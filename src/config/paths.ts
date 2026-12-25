import { homedir } from 'node:os';
import { join } from 'node:path';
export const root = join(homedir(), '.zentra');
export const sessionsPath = join(root, 'sessions');
/** Locate the optional settings file under the supplied Zentra home directory. */
export const configPath = (dir: string) => join(dir, 'config.json');
/** Build the diagnostic path for an internally generated session or execution ID. */
export const debugPath = (dir: string, id: string) =>
  join(dir, 'logs', 'debug-' + id + '.log');
