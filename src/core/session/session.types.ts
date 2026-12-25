import { z } from 'zod';
const base = z.object({
  version: z.literal(1),
  sessionId: z.uuid(),
  timestamp: z.iso.datetime(),
});
const message = z.object({
  id: z.uuid(),
  createdAt: z.iso.datetime(),
  content: z.string(),
});
export const created = base.extend({
  type: z.literal('session.created'),
  cwd: z.string(),
  model: z.string(),
});
export const turn = base.extend({
  type: z.enum(['response.completed', 'response.interrupted']),
  user: message.extend({ role: z.literal('user') }),
  assistant: message.extend({ role: z.literal('assistant') }),
  completion: z
    .object({
      responseId: z.string(),
      usage: z
        .object({ inputTokens: z.number(), outputTokens: z.number() })
        .optional(),
    })
    .optional(),
});
export type Turn = z.infer<typeof turn>;
export type Session = z.infer<typeof created> & {
  turns: Turn[];
  path: string;
  bytes: number;
};

export const sessionEvent = z.discriminatedUnion('type', [
  base.extend({
    type: z.literal('session.created'),
    payload: created.pick({ cwd: true, model: true }),
  }),
  base.extend({ type: z.literal('message.user'), payload: message }),
  base.extend({ type: z.literal('message.assistant'), payload: message }),
  base.extend({
    type: z.literal('response.completed'),
    payload: turn.shape.completion.unwrap(),
  }),
  base.extend({
    type: z.literal('response.interrupted'),
    payload: z.object({}),
  }),
]);
export type SessionEvent = z.infer<typeof sessionEvent>;
