import { readFile, stat, writeFile } from "node:fs/promises";
import { withFileMutationQueue } from "@earendil-works/pi-coding-agent";

const MAX_SIZE = 1024 * 1024;
// A longer line (minified code) is not edited by hand, and would lock up the screen.
const MAX_LINE = 10_000;

// Why a file cannot be opened.
export type Reason = "doesNotExist" | "notAFile" | "large" | "binary" | "encodingName" | "longLine" | "unreadable";

export interface ReadResult {
    content: string;
    // What was on disk, to know whether someone else changes it.
    bytes: Buffer;
}

export type Result =
    | { kind: "saved"; bytes: Buffer }
    // It is no longer what was opened: the agent or another program changed it, or it is gone.
    | { kind: "changed" }
    | { kind: "error"; message: string };

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code;

export async function read(path: string): Promise<ReadResult | { reason: Reason }> {
    try {
        const data = await stat(path);
        // Reading a pipe would never end.
        if (!data.isFile()) return { reason: "notAFile" };
        if (data.size > MAX_SIZE) return { reason: "large" };
        const bytes = await readFile(path);
        // Git recognizes binaries the same way.
        if (bytes.subarray(0, 8000).includes(0)) return { reason: "binary" };
        let content: string;
        try {
            content = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
        } catch {
            // Saving it would lose the characters that are not understood.
            return { reason: "encodingName" };
        }
        if (content.split(/\r\n|\n|\r/).some(({ length }) => length > MAX_LINE)) {
            return { reason: "longLine" };
        }
        return { content, bytes };
    } catch (error) {
        return { reason: codeOf(error) === "ENOENT" ? "doesNotExist" : "unreadable" };
    }
}

/**
 * Saves into the same file, so it keeps its permissions and, if it is a link, the link. If it
 * does not contain `before` it does not touch it, unless with `force`.
 */
export function save(path: string, content: string, before: Buffer, force = false): Promise<Result> {
    // In pi's queue, so as not to cross with an edit by the agent.
    return withFileMutationQueue(path, async (): Promise<Result> => {
        const bytes = Buffer.from(content, "utf8");
        try {
            if (!force) {
                const now = await readFile(path).catch((error: unknown) => {
                    if (codeOf(error) === "ENOENT") return undefined;
                    throw error;
                });
                if (!now?.equals(before)) {
                    return { kind: "changed" };
                }
            }
            await writeFile(path, bytes);
            return { kind: "saved", bytes };
        } catch (error) {
            return { kind: "error", message: error instanceof Error ? error.message : String(error) };
        }
    });
}
