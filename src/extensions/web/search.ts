// Search through Exa's hosted MCP server, which answers without an account, within a rate
// limit. EXA_API_KEY uses the user's own quota instead. The query is all that is sent.
export const SEARCH_URL = "https://mcp.exa.ai/mcp";
export const DEFAULT_RESULTS = 5;
export const MAX_RESULTS = 10;

export interface SearchOptions {
    signal: AbortSignal;
    apiKey?: string | undefined;
    fetcher?: typeof fetch;
}

interface Reply {
    result?: { content?: { type: string; text?: string }[]; isError?: boolean };
    error?: { message?: string };
}

// The answer comes as JSON or as a stream of events, whose last data line holds it.
export function parseReply(body: string): Reply {
    const data = body
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice("data:".length).trim())
        .filter((line) => line.startsWith("{"));
    try {
        return JSON.parse(data.at(-1) ?? body) as Reply;
    } catch {
        throw new Error("The search service returned an unreadable answer");
    }
}

export async function search(query: string, count: number, { signal, apiKey, fetcher = fetch }: SearchOptions) {
    const response = await fetcher(SEARCH_URL, {
        method: "POST",
        signal,
        headers: {
            "Content-Type": "application/json",
            Accept: "application/json, text/event-stream",
            ...(apiKey && { "x-api-key": apiKey }),
        },
        body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "tools/call",
            params: {
                name: "web_search_exa",
                arguments: { query, objective: query, numResults: Math.min(Math.max(Math.round(count), 1), MAX_RESULTS) },
            },
        }),
    });
    if (response.status === 429) {
        throw new Error(
            apiKey
                ? "The search service's limit was reached: try later"
                : "The free limit of the search service was reached: try later, or set EXA_API_KEY",
        );
    }
    if (!response.ok) {
        throw new Error(`The search failed: the service answered ${response.status}`);
    }
    const reply = parseReply(await response.text());
    const text = (reply.result?.content ?? []).flatMap((part) => (part.text ? [part.text] : [])).join("\n\n");
    if (reply.error || reply.result?.isError) {
        throw new Error(`The search failed: ${(reply.error?.message ?? text).slice(0, 300)}`);
    }
    return text || "No results.";
}
