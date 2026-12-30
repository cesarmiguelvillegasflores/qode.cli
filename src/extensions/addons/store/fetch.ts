// What the catalogs answer. Only when the user searches, or stops on something found:
// nothing else is asked for on its own.

const TIMEOUT = 20_000;
const MAX_SIZE = 4 * 1024 * 1024;

export type Fetcher = typeof fetch;

export async function getJson(url: string, signal: AbortSignal, fetcher: Fetcher = fetch): Promise<unknown> {
    const response = await fetcher(url, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT)]),
        headers: { accept: "application/json" },
    });
    if (!response.ok) {
        throw new Error(`${new URL(url).host}: HTTP ${response.status}`);
    }
    const parts: Buffer[] = [];
    let size = 0;
    for await (const part of response.body!) {
        size += part.length;
        if (size > MAX_SIZE) {
            throw new Error(`${new URL(url).host}: the answer is too large`);
        }
        parts.push(Buffer.from(part));
    }
    return JSON.parse(Buffer.concat(parts).toString("utf8"));
}

export const text = (value: unknown) => (typeof value === "string" ? value : "");
export const list = (value: unknown): Record<string, unknown>[] =>
    Array.isArray(value) ? value.filter((each) => typeof each === "object" && each !== null) : [];
export const record = (value: unknown) => (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
