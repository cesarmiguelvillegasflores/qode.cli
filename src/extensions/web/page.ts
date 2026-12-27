import { toMarkdown } from "./markdown.ts";

// Reads one page. The permission is for the address that was asked: a redirect to another site
// is not followed, it is told to the model, which has to ask for it.
export const MAX_BYTES = 5 * 1024 * 1024;
export const PART = 30_000;
const MAX_REDIRECTS = 5;

export interface PageOptions {
    signal: AbortSignal;
    offset?: number;
    fetcher?: typeof fetch;
}

export type Page =
    | { kind: "redirect"; url: string; to: string }
    | {
          kind: "page";
          url: string;
          status: number;
          type: string;
          title?: string | undefined;
          text: string;
          // Where the next part starts, if there is one.
          next?: number | undefined;
          total: number;
      };

export function parseAddress(address: string) {
    let url: URL;
    try {
        url = new URL(address);
    } catch {
        throw new Error(`Not a valid URL: ${address}`);
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
        throw new Error(`Only http and https pages can be read, not ${url.protocol}`);
    }
    if (url.username || url.password) {
        throw new Error("URLs with a user or password in them are not read");
    }
    return url;
}

// The same server, with or without "www.", and never from https down to http.
export function sameSite(from: URL, to: URL) {
    const host = (url: URL) => url.host.replace(/^www\./, "");
    return host(from) === host(to) && (to.protocol === "https:" || from.protocol === "http:");
}

async function readBody(response: Response) {
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body ?? []) {
        chunks.push(chunk);
        size += chunk.length;
        if (size >= MAX_BYTES) {
            break;
        }
    }
    return Buffer.concat(chunks).subarray(0, MAX_BYTES);
}

function decode(bytes: Buffer, type: string) {
    const charset = /charset=["']?([\w-]+)/i.exec(type)?.[1] ?? "utf-8";
    try {
        return new TextDecoder(charset).decode(bytes);
    } catch {
        return new TextDecoder().decode(bytes);
    }
}

const isText = (type: string) => type === "" || type.startsWith("text/") || /[/+](json|xml|javascript|yaml|toml)$/.test(type);

export async function readPage(address: string, { signal, offset = 0, fetcher = fetch }: PageOptions): Promise<Page> {
    let url = parseAddress(address);
    let response: Response;
    for (let redirects = 0; ; redirects++) {
        response = await fetcher(url, {
            redirect: "manual",
            signal,
            headers: { "User-Agent": "qode.cli", Accept: "text/markdown, text/html;q=0.9, */*;q=0.8" },
        });
        const location = response.status >= 300 && response.status < 400 ? response.headers.get("location") : null;
        if (!location) {
            break;
        }
        await response.body?.cancel();
        const next = parseAddress(new URL(location, url).href);
        if (!sameSite(url, next)) {
            return { kind: "redirect", url: url.href, to: next.href };
        }
        if (redirects === MAX_REDIRECTS) {
            throw new Error("Too many redirects");
        }
        url = next;
    }

    const header = response.headers.get("content-type")?.toLowerCase() ?? "";
    const type = header.split(";")[0]!.trim();
    if (!isText(type) && !type.includes("html")) {
        await response.body?.cancel();
        throw new Error(`Not a page of text (${type}): download it with bash if it is needed`);
    }
    const body = decode(await readBody(response), header);
    const page = type.includes("html") ? toMarkdown(body, url.href) : { title: undefined, text: body };
    const start = Math.min(Math.max(Math.round(offset), 0), page.text.length);
    const end = Math.min(start + PART, page.text.length);
    return {
        kind: "page",
        url: url.href,
        status: response.status,
        type,
        title: page.title,
        text: page.text.slice(start, end),
        next: end < page.text.length ? end : undefined,
        total: page.text.length,
    };
}
