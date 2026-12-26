import { readFile, stat, writeFile } from "node:fs/promises";
import { withFileMutationQueue } from "@earendil-works/pi-coding-agent";

const MAX_SIZE = 1024 * 1024;
// Una línea más larga (código minificado) no se edita a mano, y bloquearía la
// pantalla.
const MAX_LINE = 10_000;

// Por qué no se puede abrir un archivo.
export type Reason = "doesNotExist" | "notAFile" | "large" | "binary" | "encodingName" | "longLine" | "unreadable";

export interface ReadResult {
    content: string;
    // Lo que había en el disco, para saber si otro lo cambia.
    bytes: Buffer;
}

export type Result =
    | { kind: "saved"; bytes: Buffer }
    // Ya no es lo que se abrió: lo cambió el agente u otro programa, o no está.
    | { kind: "changed" }
    | { kind: "error"; message: string };

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code;

export async function read(path: string): Promise<ReadResult | { reason: Reason }> {
    try {
        const data = await stat(path);
        // Leer una tubería no terminaría nunca.
        if (!data.isFile()) return { reason: "notAFile" };
        if (data.size > MAX_SIZE) return { reason: "large" };
        const bytes = await readFile(path);
        // Git reconoce igual los binarios.
        if (bytes.subarray(0, 8000).includes(0)) return { reason: "binary" };
        let content: string;
        try {
            content = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
        } catch {
            // Al guardarlo se perderían los caracteres que no se entienden.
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
 * Guarda en el mismo archivo, así que conserva sus permisos y, si es un enlace, el
 * enlace. Si no contiene `antes` no lo toca, salvo con `forzar`.
 */
export function save(path: string, content: string, before: Buffer, force = false): Promise<Result> {
    // En la cola de Pi, para no cruzarse con una edición del agente.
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
