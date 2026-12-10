export interface FakeClaude {
  fetch: typeof fetch;
  /** The JSON bodies sent to the Messages API, in order. */
  requests: Record<string, any>[];
}

/** Stands in for the Messages API with a canned, clearly labelled pitch, so the storyteller runs with no key. */
export function fakeClaude(): FakeClaude {
  const requests: Record<string, any>[] = [];
  const fakeFetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init);
    const { pathname } = new URL(request.url);
    if (request.method !== "POST" || pathname !== "/v1/messages") {
      const message = `The fake Claude only answers POST /v1/messages, not ${request.method} ${pathname}.`;
      return Response.json({ type: "error", error: { type: "not_found_error", message } }, { status: 404 });
    }
    const body = (await request.json()) as Record<string, any>;
    requests.push(body);
    return Response.json({
      id: "msg_fake",
      type: "message",
      role: "assistant",
      model: body.model,
      content: [{ type: "text", text: "# [fake] The pitch\n\nClaude is on a tea break. Set ANTHROPIC_API_KEY for a real story." }],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
    });
  };
  return { fetch: fakeFetch, requests };
}
