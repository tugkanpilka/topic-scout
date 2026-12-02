/**
 * One HTTP POST, as the host does it. Obsidian's `requestUrl` is the only way
 * past CORS in Obsidian, so the host hands it in; the model adapters never
 * import a host. Resolves for every status; rejects only when there is no
 * answer at all.
 */
export type HttpPost = (request: {
  url: string;
  headers: Record<string, string>;
  body: string;
}) => Promise<{ status: number; text: string }>;
