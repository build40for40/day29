export interface FakeClaude {
  fetch: typeof fetch;
  /** The JSON bodies sent to the Messages API, in order. */
  requests: Record<string, any>[];
}

/**
 * Stands in for the Messages API with a canned, clearly labelled pitch, so the storyteller runs with no key.
 * Pass `turns` to script a chat: each structured request gets the next one back as JSON, and the last one repeats.
 */
export function fakeClaude(turns: unknown[] = []): FakeClaude {
  let next = 0;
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
      content: [{ type: "text", text: body.output_config?.format && turns.length ? JSON.stringify(turns[Math.min(next++, turns.length - 1)]) : "# [fake] The pitch\n\nClaude is on a tea break. Set ANTHROPIC_API_KEY for a real story." }],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
    });
  };
  return { fetch: fakeFetch, requests };
}

/** A scripted chat for `pnpm chat --fake`: obviously made up, but it shows the shape, citations included. */
export const FAKE_TURNS = [
  {
    reply:
      "[fake] Thanks. Before any numbers, Lenny's rule is to know the business type and stage first [L-retention]. Paul Graham would start somewhere else: who wants this so badly they'd use a rough version from people they've never heard of [PG-startupideas]? Name three real people.",
    subject: "Teapot Labs (fake)",
    businessType: "consumer hardware",
    stage: "pre-fit",
    evidence: [{ title: "What they're building", kind: "story", text: "A smart teapot that texts you.", value: null, unit: null, dimensions: ["world-view"] }],
    scores: [{ dimension: "world-view", score: 1, why: "[fake] A product, not yet a view of the future." }],
    failureModes: [],
    done: false,
    next: { dimension: "pull", followUp: "broad-group", why: "[fake] You said who it's for in general terms, so this is Lenny's ask for three real people." },
  },
  {
    reply:
      "[fake] Three named people who'd miss it is a real start. Sean Ellis told Lenny the bar is 40% saying they'd be very disappointed without it [LP-ellis], and that retention is the proof. That's my last fake question. Type /position to see the ending.",
    subject: null,
    businessType: null,
    stage: null,
    evidence: [{ title: "Three people who'd miss it", kind: "quote", text: "Named by the founder.", value: 3, unit: "people", dimensions: ["pull"] }],
    scores: [{ dimension: "pull", score: 1, why: "[fake] Named fans, no numbers yet." }],
    failureModes: [],
    done: true,
    next: { dimension: "pull", followUp: "fans-exist", why: "[fake] You named people who'd miss it, so this is Sean Ellis's follow-up." },
  },
];
