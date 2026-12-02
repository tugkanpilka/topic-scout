/**
 * The longest reply a run may get (Backend: `REPLY_TOKEN_LIMITS['placement']`).
 * A reply that reaches it is the model repeating itself into unclosed JSON.
 */
export const REPLY_TOKENS = 16_384;

/**
 * Room for the model's thinking on top of the reply, for services that count
 * thinking against the output limit (Backend: `UNBUDGETED_THINKING_TOKENS`).
 */
export const THINKING_ROOM = 32_768;
