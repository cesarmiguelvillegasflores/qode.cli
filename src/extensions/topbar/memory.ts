import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { Usage, UsageWindow } from "./usage.ts";

// Junto a qode.json, en el directorio de Pi, pero aparte: se escribe a menudo
// y no debe arriesgar los ajustes.
export const USAGE_FILE = "qode-usage.json";

/** Lo último que se supo del uso de un plan, y cuándo. */
export interface MemoryEntry {
    usage: Usage;
    when: number;
}

/**
 * Lo último que se supo del uso de cada plan (por `planOf()`), compartido por
 * todas las sesiones del proceso y, a través del archivo, por todas las
 * ventanas de qode abiertas: así una sesión nueva lo muestra al momento aunque
 * el proveedor no responda (Anthropic da 429 si se le pregunta seguido).
 */
export interface UsageMemory {
    remember(plan: string): MemoryEntry | undefined;
    /** Termina cuando se escribe, o enseguida si ya había una escritura. */
    save(plan: string, usage: Usage, when?: number): Promise<void>;
    /** Trae del archivo lo más nuevo. Nunca falla. */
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

/** Los recuerdos válidos de un archivo; lo que no se entiende se ignora. */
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

/** Pasa a `destino` lo que en `origen` es más nuevo. */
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
 * Con `ruta`, la memoria se guarda en ese archivo; sin ella, solo vive en el
 * proceso. Todo es asíncrono para no frenar a Pi, y nunca hay dos escrituras
 * a la vez: lo que se guarda mientras tanto va en la siguiente.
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
            // Otra ventana de qode pudo guardar otro plan, o uno más nuevo.
            merge(memories, await readFileData(file));
            await mkdir(dirname(file), { recursive: true });
            // Escribir aparte y renombrar: quien lea nunca ve un archivo a medias.
            const temporary = `${file}.${process.pid}.tmp`;
            await writeFile(temporary, `${JSON.stringify(Object.fromEntries(memories))}\n`);
            await rename(temporary, file);
        } catch {
            // Sin disco, la memoria sigue funcionando en el proceso.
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
