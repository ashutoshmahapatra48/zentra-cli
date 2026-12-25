import { z } from 'zod';
export const settings = z.strictObject({
  model: z
    .string()
    .regex(/^[\w.:-]+$/)
    .default('gpt-4.1-mini'),
  maxTurns: z.number().int().positive().default(20),
  logLevel: z.enum(['debug', 'info', 'warn', 'error']).default('debug'),
});
