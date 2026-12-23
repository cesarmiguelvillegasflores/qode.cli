import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { esIdioma } from "../../comun/idioma.ts";
import type { Idioma } from "../../comun/idioma.ts";

// Los ajustes de qode van en su propio archivo: settings.json es de Pi.
export const ARCHIVO_AJUSTES = "qode.json";

function leer(ruta: string): Record<string, unknown> {
    let texto: string;
    try {
        texto = readFileSync(ruta, "utf8");
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") {
            return {};
        }
        throw error;
    }
    const datos: unknown = JSON.parse(texto);
    if (typeof datos !== "object" || datos === null || Array.isArray(datos)) {
        throw new Error(`${ruta}: invalid JSON object`);
    }
    return datos as Record<string, unknown>;
}

// El idioma elegido, o undefined si no se eligió o el archivo no es válido.
export function leerIdioma(ruta: string): Idioma | undefined {
    try {
        const { language } = leer(ruta);
        return esIdioma(language) ? language : undefined;
    } catch {
        return undefined;
    }
}

// Conserva las demás claves. Falla antes que sobrescribir un archivo dañado,
// que el usuario puede querer arreglar.
export function guardarIdioma(ruta: string, idioma: Idioma) {
    const datos = { ...leer(ruta), language: idioma };
    mkdirSync(dirname(ruta), { recursive: true });
    writeFileSync(ruta, `${JSON.stringify(datos, null, 2)}\n`);
}
