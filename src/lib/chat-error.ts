/** A chat failure the caller may read about; `chat-response` turns it into a response. */
export class ChatError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}
