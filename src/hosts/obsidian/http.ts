import { requestUrl } from 'obsidian';

import type { HttpPost } from '../../llm/http';

/**
 * `HttpPost` on Obsidian's `requestUrl`: the only way past CORS inside
 * Obsidian. `throw: false` hands every status back, so the model adapter
 * reads a 401 or a 429 itself; only no answer at all rejects.
 */
export const obsidianPost: HttpPost = async ({ url, headers, body }) => {
  const response = await requestUrl({
    url,
    method: 'POST',
    headers,
    body,
    contentType: 'application/json',
    throw: false,
  });
  return { status: response.status, text: response.text };
};
