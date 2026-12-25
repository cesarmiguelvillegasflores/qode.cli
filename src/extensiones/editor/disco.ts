import { readFile, stat, writeFile } from "node:fs/promises";
import { withFileMutationQueue } from "@earendil-works/pi-coding-agent";

const TAMANO_MAXIMO = 1024 * 1024;
// Una línea más larga (código minificado) no se edita a mano, y bloquearía la
// pantalla.
const LINEA_MAXIMA = 10_000;

// Por qué no se puede abrir un archivo.
export type Motivo = "noExiste" | "noEsArchivo" | "grande" | "binario" | "codificacion" | "lineaLarga" | "ilegible";

export interface Leido {
    contenido: string;
    // Lo que había en el disco, para saber si otro lo cambia.
    bytes: Buffer;
}

export type Resultado =
    | { tipo: "guardado"; bytes: Buffer }
    // Ya no es lo que se abrió: lo cambió el agente u otro programa, o no está.
    | { tipo: "cambiado" }
    | { tipo: "error"; mensaje: string };

const codigoDe = (error: unknown) => (error as NodeJS.ErrnoException).code;

export async function leer(ruta: string): Promise<Leido | { motivo: Motivo }> {
    try {
        const datos = await stat(ruta);
        // Leer una tubería no terminaría nunca.
        if (!datos.isFile()) return { motivo: "noEsArchivo" };
        if (datos.size > TAMANO_MAXIMO) return { motivo: "grande" };
        const bytes = await readFile(ruta);
        // Git reconoce igual los binarios.
        if (bytes.subarray(0, 8000).includes(0)) return { motivo: "binario" };
        let contenido: string;
        try {
            contenido = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
        } catch {
            // Al guardarlo se perderían los caracteres que no se entienden.
            return { motivo: "codificacion" };
        }
        if (contenido.split(/\r\n|\n|\r/).some(({ length }) => length > LINEA_MAXIMA)) {
            return { motivo: "lineaLarga" };
        }
        return { contenido, bytes };
    } catch (error) {
        return { motivo: codigoDe(error) === "ENOENT" ? "noExiste" : "ilegible" };
    }
}

/**
 * Guarda en el mismo archivo, así que conserva sus permisos y, si es un enlace, el
 * enlace. Si no contiene `antes` no lo toca, salvo con `forzar`.
 */
export function guardar(ruta: string, contenido: string, antes: Buffer, forzar = false): Promise<Resultado> {
    // En la cola de Pi, para no cruzarse con una edición del agente.
    return withFileMutationQueue(ruta, async (): Promise<Resultado> => {
        const bytes = Buffer.from(contenido, "utf8");
        try {
            if (!forzar) {
                const ahora = await readFile(ruta).catch((error: unknown) => {
                    if (codigoDe(error) === "ENOENT") return undefined;
                    throw error;
                });
                if (!ahora?.equals(antes)) {
                    return { tipo: "cambiado" };
                }
            }
            await writeFile(ruta, bytes);
            return { tipo: "guardado", bytes };
        } catch (error) {
            return { tipo: "error", mensaje: error instanceof Error ? error.message : String(error) };
        }
    });
}
