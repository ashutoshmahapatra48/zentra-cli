import type {
  Message,
  Completion,
} from '../core/conversation/conversation.types.js';
export interface Provider {
  /**
   * Stream an ordered conversation through the selected model.
   * @param messages Completed context followed by the current user message.
   * @param signal Aborts generation when the caller cancels.
   * @param emit Receives incremental text as it arrives.
   * @returns Response ID and token counts when available.
   */
  stream(
    messages: Message[],
    signal: AbortSignal,
    emit: (text: string) => void,
  ): Promise<Completion>;
}
