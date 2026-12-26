import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { Usage, UsageWindow } from "./usage.ts";

// Beside qode.json, in pi's directory, but apart: it is written often and must not risk the
// settings.
export const USAGE_FILE = "qode-usage.json";

/** The last thing known of a plan's usage, and when. */
export interface MemoryEntry {
    usage: Usage;
    when: number;
}

/**
 * The last thing known of each plan's usage (by `planOf()`), shared by all the process's
 * sessions and, through the file, by all the open qode windows: so a new session shows it at
 * once even if the provider does not respond (Anthropic gives 429 if asked too often).
 */
export interface UsageMemory {
    remember(plan: string): MemoryEntry | undefined;
    /** Ends when it is written, or right away if there was already a write. */
    save(plan: string, usage: Usage, when?: number): Promise<void>;
    /** Brings the newest from the file. Never fails. */
    update(): Promise<void>;
}

function isNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value);
}

function isWindow(value: unknown): value is UsageWindow {
    const v = value as Record<string, unknown> | null;
    return (
        typeof v === "object" &&
        v !== null &&
        isNumber(v["percentage"]) &&
        (v["name"] === undefined || typeof v["name"] === "string") &&
        (v["resetAt"] === undefined || isNumber(v["resetAt"]))
    );
}

function isUsage(value: unknown): value is Usage {
    const u = value as Record<string, unknown> | null;
    if (typeof u !== "object" || u === null) return false;
    if ("windows" in u) return Array.isArray(u["windows"]) && u["windows"].every(isWindow);
    return isNumber(u["spent"]);
}

/** The valid entries of a file; what is not understood is ignored. */
export function readMemories(text: string): Map<string, MemoryEntry> {
    const memories = new Map<string, MemoryEntry>();
    let data: unknown;
    try {
        data = JSON.parse(text);
    } catch {
        return memories;
    }
    if (typeof data !== "object" || data === null || Array.isArray(data)) return memories;
    for (const [plan, value] of Object.entries(data)) {
        const r = value as Record<string, unknown> | null;
        if (typeof r === "object" && r !== null && isUsage(r["usage"]) && isNumber(r["when"])) {
            memories.set(plan, { usage: r["usage"], when: r["when"] });
        }
    }
    return memories;
}

/** Passes to `target` what is newer in `origin`. */
function merge(target: Map<string, MemoryEntry>, origin: Map<string, MemoryEntry>) {
    for (const [plan, memoryEntry] of origin) {
        const current = target.get(plan);
        if (!current || memoryEntry.when > current.when) {
            target.set(plan, memoryEntry);
        }
    }
}

async function readFileData(path: string): Promise<Map<string, MemoryEntry>> {
    try {
        return readMemories(await readFile(path, "utf8"));
    } catch {
        return new Map();
    }
}

/**
 * With `path`, the memory is saved in that file; without it, it only lives in the process.
 * Everything is asynchronous so as not to slow pi down, and there are never two writes at once:
 * what is saved meanwhile goes in the next one.
 */
export function createMemory(path?: () => string): UsageMemory {
    const memories = new Map<string, MemoryEntry>();
    let writing = false;
    let pending = false;

    async function write() {
        if (!path) return;
        if (writing) {
            pending = true;
            return;
        }
        writing = true;
        try {
            const file = path();
            // Another qode window may have saved another plan, or a newer one.
            merge(memories, await readFileData(file));
            await mkdir(dirname(file), { recursive: true });
            // Write apart and rename: whoever reads never sees a half-written file.
            const temporary = `${file}.${process.pid}.tmp`;
            await writeFile(temporary, `${JSON.stringify(Object.fromEntries(memories))}\n`);
            await rename(temporary, file);
        } catch {
            // Without a disk, the memory keeps working in the process.
        } finally {
            writing = false;
        }
        if (pending) {
            pending = false;
            void write();
        }
    }

    return {
        remember: (plan) => memories.get(plan),
        save(plan, usage, when = Date.now()) {
            memories.set(plan, { usage, when });
            return write();
        },
        async update() {
            if (path) {
                merge(memories, await readFileData(path()));
            }
        },
    };
}
