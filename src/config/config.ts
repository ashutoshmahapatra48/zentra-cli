import { readFile } from 'node:fs/promises';
import { configPath } from './paths.js';
import { settings } from './config.schema.js';
import { z } from 'zod';
import { AppError } from '../errors/app-error.js';

/**
 * Validate the API key and resolve settings in descending order of priority.
 * @param root Zentra home directory containing the optional config.json.
 * @param model Explicit model override from the command line.
 * @param env Environment overrides, including the only accepted source of the API key.
 * @returns Validated settings with file and schema defaults applied.
 * @throws AppError if the key is missing or any supplied settings are invalid.
 */
export async function config(
  root: string,
  model?: string,
  env: NodeJS.ProcessEnv = process.env,
) {
  const key = z.string().trim().regex(/^\S+$/).safeParse(env.OPENAI_API_KEY);
  if (!key.success) {
    throw new AppError(
      'CONFIGURATION_ERROR',
      'Set OPENAI_API_KEY in your shell or in the checkout .env for npm start and npm run dev.',
    );
  }
  try {
    const raw = await readFile(configPath(root), 'utf8').catch(
      // A missing settings file is normal. Permission and other read failures must surface.
      (error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return '{}';
        throw error;
      },
    );
    const file = z.record(z.string(), z.unknown()).parse(JSON.parse(raw));
    const options = settings.parse({
      ...file,
      model: model ?? env.OPENAI_MODEL ?? file.model,
      logLevel: env.ZENTRA_LOG_LEVEL ?? file.logLevel,
    });

    return { ...options, key: key.data };
  } catch (error) {
    throw new AppError(
      'CONFIGURATION_ERROR',
      'Check ~/.zentra/config.json (model, logLevel, maxTurns), OPENAI_MODEL and ZENTRA_LOG_LEVEL.',
      error,
    );
  }
}
