import { createClient } from './openai.client.js';
import { systemPrompt } from '../../prompts/system.prompt.js';
import OpenAI from 'openai';
import { AppError } from '../../errors/app-error.js';
import type { Provider } from '../provider.interface.js';

/** Map SDK failures to safe application errors while retaining the cause and retry policy. */
export function normalize(error: unknown) {
  if (error instanceof AppError) return error;
  if (error instanceof OpenAI.APIConnectionError)
    return new AppError('NETWORK_ERROR', 'Check your connection.', error, true);
  if (error instanceof OpenAI.APIError) {
    if (error.status === 401 || error.status === 403)
      return new AppError(
        'AUTHENTICATION_ERROR',
        'Check your OpenAI key and access.',
        error,
      );
    if (error.status === 429)
      return new AppError(
        'RATE_LIMIT_ERROR',
        'Rate limit reached. Try later.',
        error,
        true,
      );
    if ((error.status ?? 0) >= 500)
      return new AppError(
        'PROVIDER_ERROR',
        'Service unavailable.',
        error,
        true,
      );
  }
  return new AppError(
    'PROVIDER_ERROR',
    'Response interrupted. Check model and try again.',
    error,
  );
}
/** Create a Responses API provider for the configured model and credential. */
export function openai(key: string, model: string): Provider {
  const client = createClient(key);
  return {
    /**
     * Send local message history and forward text and refusal deltas until completion.
     * @returns Response metadata and optional token usage.
     * @throws AppError if generation is cancelled, incomplete or fails.
     */
    async stream(messages, signal, emit) {
      let started = false;
      for (let attempt = 0; ; attempt++) {
        try {
          const events = await client.responses.create(
            {
              model,
              store: false,
              instructions: systemPrompt,
              input: messages.map(({ role, content }) => ({ role, content })),
              stream: true,
            },
            { signal },
          );
          for await (const event of events) {
            if (
              event.type === 'response.output_text.delta' ||
              event.type === 'response.refusal.delta'
            ) {
              started = true;
              emit(event.delta);
            }
            if (event.type === 'response.completed') {
              const { id, usage } = event.response;
              return {
                responseId: id,
                usage: usage && {
                  inputTokens: usage.input_tokens,
                  outputTokens: usage.output_tokens,
                },
              };
            }
            if (
              ['error', 'response.failed', 'response.incomplete'].includes(
                event.type,
              )
            )
              break;
          }
          throw new AppError('PROVIDER_ERROR', 'Incomplete response.');
        } catch (error) {
          if (signal.aborted)
            throw new AppError('REQUEST_CANCELLED', 'Cancelled.', error);
          const failure = normalize(error);
          // Once a delta reaches the caller, retrying could duplicate the visible and saved answer.
          if (started || attempt >= 1 || !failure.retryable) throw failure;
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
      }
    },
  };
}
