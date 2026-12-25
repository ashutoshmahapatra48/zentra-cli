export type Message = {
  role: 'user' | 'assistant';
  content: string;
  id: string;
  createdAt: string;
};
export type Completion = {
  responseId: string;
  usage?: { inputTokens: number; outputTokens: number };
};
