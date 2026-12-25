import OpenAI from 'openai';
/** Create an SDK client with automatic retries disabled so the provider can account for partial output. */
export function createClient(key: string) {
  return new OpenAI({ apiKey: key, maxRetries: 0 });
}
